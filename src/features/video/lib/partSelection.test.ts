import { shouldSelectPart } from '@/features/video/lib/partSelection'
import type { VideoPart } from '@/features/video/types'
import { describe, expect, it } from 'vitest'

/** Minimal VideoPart factory for tests. */
const makePart = (overrides: Partial<VideoPart> = {}): VideoPart => ({
  part: 'Part',
  defaultTitle: 'Part',
  page: 1,
  cid: 100,
  duration: 60,
  videoQualities: [],
  audioQualities: [],
  thumbnail: { url: '' },
  subtitles: [],
  ...overrides,
})

describe('shouldSelectPart', () => {
  describe('bangumi with a requested epId', () => {
    const ctx = {
      contentType: 'bangumi' as const,
      videoEpId: 825757,
      pending: null,
    }

    it('selects only the part whose epId matches', () => {
      expect(shouldSelectPart(makePart({ epId: 825757 }), ctx)).toBe(true)
      expect(shouldSelectPart(makePart({ epId: 999999 }), ctx)).toBe(false)
    })

    it('does not fall back to selecting everything when epId is set', () => {
      expect(shouldSelectPart(makePart({ epId: 1 }), ctx)).toBe(false)
    })
  })

  describe('bangumi reached via an av ?p=N URL (pending outranks epId)', () => {
    // Regression (verification): av…?p=3 resolves to a bangumi whose
    // top-level epId points at episode 1 — pending must win or part 1
    // gets selected no matter which p the URL named.
    it('selects by pending.page even when videoEpId points elsewhere', () => {
      const ctx = {
        contentType: 'bangumi' as const,
        videoEpId: 825757,
        pending: { bvid: 'av123', cid: null, page: 3 },
      }
      expect(shouldSelectPart(makePart({ epId: 825757, page: 1 }), ctx)).toBe(
        false,
      )
      expect(shouldSelectPart(makePart({ epId: 999999, page: 3 }), ctx)).toBe(
        true,
      )
    })
  })

  describe('video with a pending download', () => {
    it('selects by cid when pending.cid is provided', () => {
      const ctx = {
        contentType: 'video' as const,
        pending: { bvid: 'BV1xx', cid: 200, page: 1 },
      }
      expect(shouldSelectPart(makePart({ cid: 200 }), ctx)).toBe(true)
      expect(shouldSelectPart(makePart({ cid: 999 }), ctx)).toBe(false)
    })

    it('selects by page when pending.cid is null', () => {
      const ctx = {
        contentType: 'video' as const,
        pending: { bvid: 'BV1xx', cid: null, page: 3 },
      }
      expect(shouldSelectPart(makePart({ page: 3 }), ctx)).toBe(true)
      expect(shouldSelectPart(makePart({ page: 1 }), ctx)).toBe(false)
    })
  })

  describe('default (no specific target)', () => {
    const ctx = {
      contentType: 'video' as const,
      pending: null,
    }

    it('selects every part', () => {
      expect(shouldSelectPart(makePart(), ctx)).toBe(true)
      expect(shouldSelectPart(makePart({ page: 84 }), ctx)).toBe(true)
    })

    it('selects every part for bangumi without epId', () => {
      const bangumiCtx = {
        contentType: 'bangumi' as const,
        videoEpId: undefined,
        pending: null,
      }
      expect(shouldSelectPart(makePart(), bangumiCtx)).toBe(true)
    })
  })
})
