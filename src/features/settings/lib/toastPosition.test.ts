import { describe, expect, it } from 'vitest'

import {
  DEFAULT_TOAST_POSITION,
  TOAST_POSITIONS,
  parseToastPosition,
} from './toastPosition'

describe('parseToastPosition', () => {
  it.each(TOAST_POSITIONS)('keeps the stored position %s', (position) => {
    expect(parseToastPosition(position)).toBe(position)
  })

  it('falls back to bottom-right when nothing is stored', () => {
    expect(parseToastPosition(undefined)).toBe(DEFAULT_TOAST_POSITION)
  })

  it('falls back to bottom-right for an unknown value', () => {
    expect(parseToastPosition('middle')).toBe(DEFAULT_TOAST_POSITION)
  })
})
