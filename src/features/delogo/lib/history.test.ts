import { describe, expect, it } from 'vitest'

import {
  HISTORY_LIMIT,
  commitHistory,
  emptyHistory,
  redoHistory,
  undoHistory,
} from './history'

describe('history', () => {
  it('commitHistory pushes the present and clears the future', () => {
    const committed = commitHistory(emptyHistory(0), 1)
    const undone = undoHistory(committed)
    const next = commitHistory(undone, 2)

    expect(next).toEqual({ past: [0], present: 2, future: [] })
  })

  it('undoHistory and redoHistory walk the stacks', () => {
    const start = commitHistory(commitHistory(emptyHistory(0), 1), 2)

    const once = undoHistory(start)
    const twice = undoHistory(once)
    const redone = redoHistory(twice)
    const redoneTwice = redoHistory(redone)

    expect(once.present).toBe(1)
    expect(twice.present).toBe(0)
    expect(redone.present).toBe(1)
    expect(redoneTwice.present).toBe(2)
  })

  it('undoHistory and redoHistory are no-ops at the ends', () => {
    const history = commitHistory(emptyHistory(0), 1)
    const undone = undoHistory(history)

    expect(undoHistory(undone)).toBe(undone)
    expect(redoHistory(history)).toBe(history)
  })

  it('commitHistory caps the past at 50', () => {
    let history = emptyHistory(0)
    for (let i = 1; i <= HISTORY_LIMIT + 1; i += 1) {
      history = commitHistory(history, i)
    }

    expect(history.past).toHaveLength(50)
    expect(history.past[0]).toBe(1)
    expect(history.present).toBe(51)
  })
})
