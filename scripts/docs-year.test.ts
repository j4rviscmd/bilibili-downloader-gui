import { afterEach, describe, expect, it, vi } from 'vitest'

import { withYear } from '../docs/src/lib/year'

afterEach(() => vi.useRealTimers())

describe('docs withYear', () => {
  it('replaces every {year} placeholder with the current year', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2031, 5, 15))
    expect(withYear('Best downloaders in {year}')).toBe(
      'Best downloaders in 2031',
    )
    expect(withYear('{year} guide — {year} update')).toBe(
      '2031 guide — 2031 update',
    )
  })

  it('leaves text without the placeholder unchanged', () => {
    expect(withYear('How to download')).toBe('How to download')
  })
})
