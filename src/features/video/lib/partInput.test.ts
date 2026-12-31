import type { SubtitleConfig, Video, VideoPart } from '@/features/video/types'
import { describe, expect, it } from 'vitest'
import { partInputFor } from './partInput'

const makePart = (o: Partial<VideoPart> = {}): VideoPart => ({
  part: 'Part',
  defaultTitle: 'Part',
  rawTitle: 'Part',
  page: 1,
  cid: 100,
  duration: 60,
  videoQualities: [],
  audioQualities: [],
  thumbnail: { url: 'https://i0.hdslb.com/thumb.jpg' },
  subtitles: [],
  ...o,
})

const parts = [makePart(), makePart({ page: 2, cid: 200, defaultTitle: 'P2' })]
const video: Video = {
  title: 'Video',
  bvid: 'BV1',
  parts,
  isLimitedQuality: false,
  contentType: 'video',
}
const defaultSubtitle: SubtitleConfig = { mode: 'off', selectedLans: [] }

const selectedPages = (
  pending: {
    bvid: string
    cid: number | null
    page: number
  } | null,
) =>
  parts
    .map((p) =>
      partInputFor(video, p, {
        pending,
        defaultSubtitle,
        defaultDanmaku: false,
      }),
    )
    .filter((pi) => pi.selected)
    .map((pi) => pi.page)

describe('partInputFor', () => {
  it('selects the part whose cid matches', () => {
    expect(selectedPages({ bvid: 'BV1', cid: 200, page: 1 })).toEqual([2])
  })

  it('selects by page when cid is null', () => {
    expect(selectedPages({ bvid: 'BV1', cid: null, page: 2 })).toEqual([2])
  })

  it('selects every part without a pending download', () => {
    const many = Array.from({ length: 11 }, (_, i) =>
      makePart({ page: i + 1, cid: i + 1 }),
    )
    expect(
      many.map(
        (p) =>
          partInputFor({ ...video, parts: many }, p, {
            pending: null,
            defaultSubtitle,
            defaultDanmaku: false,
          }).selected,
      ),
    ).toEqual(many.map(() => true))
  })

  it('maps part fields with empty quality and the default subtitle', () => {
    const [pi] = parts.map((p) =>
      partInputFor(video, p, {
        pending: null,
        defaultSubtitle,
        defaultDanmaku: false,
      }),
    )
    expect(pi).toEqual({
      cid: 100,
      page: 1,
      title: 'Part',
      videoQuality: '',
      audioQuality: '',
      selected: true,
      duration: 60,
      subtitle: defaultSubtitle,
      danmaku: false,
      thumbnailUrl: 'https://i0.hdslb.com/thumb.jpg',
      rawTitle: 'Part',
      qualitiesLoading: false,
    })
  })

  it('carries the default danmaku flag', () => {
    const [pi] = parts.map((p) =>
      partInputFor(video, p, {
        pending: null,
        defaultSubtitle,
        defaultDanmaku: true,
      }),
    )
    expect(pi.danmaku).toBe(true)
  })
})
