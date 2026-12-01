/**
 * watch-history lib utils suite.
 *
 * Pure formatting functions. The setup i18next mock makes `i18n.t` an
 * identity `t`, so i18n-backed formatters return their raw key —
 * interpolation is only observable where the key itself carries
 * {{placeholders}} (none do today).
 *
 * formatRelativeTime reads Date.now(), so timestamps are computed from a
 * frozen "now" instead of hard-coded epoch values.
 */

import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  calculateProgress,
  formatDuration,
  formatDurationShort,
  formatRelativeTime,
} from './utils'

const NOW = new Date('2026-08-30T12:00:00Z').getTime()

/** Seconds ago relative to the frozen NOW. */
const secondsAgo = (s: number) => Math.floor(NOW / 1000) - s

const finite = fc.double({ noNaN: true, noDefaultInfinity: true })
const positive = fc.double({
  min: Number.MIN_VALUE,
  noNaN: true,
  noDefaultInfinity: true,
})
const nonPositive = fc.double({ max: 0, noNaN: true, noDefaultInfinity: true })

const SHAPE = /^\d+:\d{2}(?::\d{2})?$/

// Note: non-negative because formatDurationShort does not clamp negatives (unlike audio's formatDuration); max 1e9 keeps the floor exact in double precision
const seconds = fc.double({
  min: 0,
  max: 1e9,
  noNaN: true,
  noDefaultInfinity: true,
})

const parse = (s: string): number =>
  s.split(':').reduce((total, part) => total * 60 + Number(part), 0)

describe('formatRelativeTime', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('falls back to justNow under one minute', () => {
    expect(formatRelativeTime(secondsAgo(30))).toBe('watchHistory.time.justNow')
  })

  it('uses the minutes bucket for less than an hour', () => {
    expect(formatRelativeTime(secondsAgo(90))).toBe(
      'watchHistory.time.minutesAgo',
    )
  })

  it('uses the hours bucket for less than a day', () => {
    expect(formatRelativeTime(secondsAgo(2 * 3600))).toBe(
      'watchHistory.time.hoursAgo',
    )
  })

  it('uses the days bucket beyond 24h', () => {
    expect(formatRelativeTime(secondsAgo(3 * 86400))).toBe(
      'watchHistory.time.daysAgo',
    )
  })
})

describe('formatDuration', () => {
  it('formats without the hours part under one hour', () => {
    expect(formatDuration(330)).toBe('watchHistory.time.durationMS')
  })

  it('keeps the hours part at one hour and above', () => {
    expect(formatDuration(6711)).toBe('watchHistory.time.durationHMS')
  })
})

describe('formatDurationShort', () => {
  it('formats m:ss under one hour with zero-padded seconds', () => {
    expect(formatDurationShort(205)).toBe('3:25')
  })

  it('formats h:mm:ss at one hour and above', () => {
    expect(formatDurationShort(6713)).toBe('1:51:53')
  })

  it('always renders m:ss or h:mm:ss', () => {
    fc.assert(
      fc.property(seconds, (s) => {
        expect(formatDurationShort(s)).toMatch(SHAPE)
      }),
    )
  })

  it('parses back to the floored input', () => {
    fc.assert(
      fc.property(seconds, (s) => {
        expect(parse(formatDurationShort(s))).toBe(Math.floor(s))
      }),
    )
  })
})

describe('calculateProgress', () => {
  it('returns 0 for a non-positive duration', () => {
    expect(calculateProgress(50, 0)).toBe(0)
    expect(calculateProgress(50, -10)).toBe(0)
  })

  it('clamps the ratio into 0-100', () => {
    expect(calculateProgress(50, 100)).toBe(50)
    expect(calculateProgress(150, 100)).toBe(100)
    expect(calculateProgress(-10, 100)).toBe(0)
  })

  it('stays within 0-100 for any finite input', () => {
    fc.assert(
      fc.property(finite, finite, (progress, duration) => {
        const pct = calculateProgress(progress, duration)
        expect(pct).toBeGreaterThanOrEqual(0)
        expect(pct).toBeLessThanOrEqual(100)
      }),
    )
  })

  it('is 0 for any non-positive duration', () => {
    fc.assert(
      fc.property(finite, nonPositive, (progress, duration) => {
        expect(calculateProgress(progress, duration)).toBe(0)
      }),
    )
  })

  it('is 100 once progress reaches the duration', () => {
    fc.assert(
      fc.property(positive, positive, (duration, extra) => {
        expect(calculateProgress(duration + extra, duration)).toBe(100)
      }),
    )
  })

  it('never decreases as progress grows', () => {
    fc.assert(
      fc.property(finite, positive, fc.nat(), (progress, duration, step) => {
        const before = calculateProgress(progress, duration)
        const after = calculateProgress(progress + step, duration)
        expect(after).toBeGreaterThanOrEqual(before)
      }),
    )
  })
})
