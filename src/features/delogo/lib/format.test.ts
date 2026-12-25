import { describe, expect, it } from 'vitest'

import { formatDuration } from './format'

describe('formatDuration', () => {
  it('shows minutes and seconds below one hour, dropping fractions', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(9.9)).toBe('0:09')
    expect(formatDuration(61)).toBe('1:01')
  })

  it('switches to hours and keeps minutes padded', () => {
    expect(formatDuration(3600)).toBe('1:00:00')
    expect(formatDuration(3661)).toBe('1:01:01')
  })
})
