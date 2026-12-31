import { store } from '@/app/store'
import { setSettings } from '@/features/settings/settingsSlice'
import type { Settings } from '@/features/settings/type'
import type { Video } from '@/features/video/types'
import { mockInvoke } from '@/test/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveQueueTarget } from './resolveQueueTarget'

const video: Video = {
  title: 'Video',
  bvid: 'BV1',
  isLimitedQuality: false,
  contentType: 'video',
  ownerName: null,
  parts: [1, 2].map((n) => ({
    part: `Part ${n}`,
    defaultTitle: `Video - Part ${n}`,
    rawTitle: `Part ${n}`,
    page: n,
    cid: n * 100,
    duration: 60,
    videoQualities: [],
    audioQualities: [],
    thumbnail: { url: `https://i0.hdslb.com/p${n}.jpg` },
    subtitles: [],
  })),
}

async function resolvePart(target: Parameters<typeof resolveQueueTarget>[0]) {
  const result = await resolveQueueTarget(target)
  if ('parts' in result) throw new Error('expected a single part')
  return result
}

describe('resolveQueueTarget', () => {
  let prev: Settings

  beforeEach(() => {
    vi.clearAllMocks()
    prev = store.getState().settings
    mockInvoke.mockResolvedValue(video)
  })

  afterEach(() => {
    store.dispatch(setSettings(prev))
  })

  it('picks the part whose cid matches', async () => {
    const r = await resolvePart({ videoId: 'BV1', page: 1, cid: 200 })
    expect(r.cid).toBe(200)
    expect(r.payload).toMatchObject({ cid: 200, page: 2 })
    expect(r.title).toBe('Video - Part 2')
  })

  it('picks the part whose page matches when cid is null', async () => {
    const r = await resolvePart({ videoId: 'BV1', page: 2, cid: null })
    expect(r.cid).toBe(200)
    expect(r.payload.cid).toBe(200)
  })

  it('rejects with ERR::PART_NOT_FOUND when no part matches', async () => {
    await expect(
      resolvePart({ videoId: 'BV1', page: 9, cid: null }),
    ).rejects.toThrow(/ERR::PART_NOT_FOUND/)
  })

  it('expands every part for a whole-video target with the batch settings applied', async () => {
    const result = await resolveQueueTarget({
      videoId: 'BV1',
      page: null,
      cid: null,
      settings: {
        videoQuality: '64',
        audioQuality: null,
        subtitle: { mode: 'off', selectedLans: [] },
        danmaku: null,
        outputDir: null,
        outputSubdir: '合集',
      },
    })
    if (!('parts' in result)) throw new Error('expected an expansion')
    expect(result.parts.map((p) => p.payload.page)).toEqual([1, 2])
    expect(result.parts[1]).toMatchObject({ cid: 200, title: 'Video - Part 2' })
    expect(result.parts[1].payload).toMatchObject({
      page: 2,
      quality: 64,
      outputSubdir: '合集',
    })
  })

  it('propagates a view API failure', async () => {
    mockInvoke.mockRejectedValue('ERR::VIDEO_NOT_FOUND')
    await expect(
      resolvePart({ videoId: 'BV-fresh', page: 1, cid: null }),
    ).rejects.toContain('ERR::VIDEO_NOT_FOUND')
  })

  it('builds an auto-quality payload with the settings default subtitle', async () => {
    const r = await resolvePart({ videoId: 'BV1', page: 2, cid: 200 })
    expect(r.payload).toMatchObject({
      quality: null,
      audioQuality: null,
      outputDir: null,
      page: 2,
      videoId: 'BV1',
      filename: 'Video - Part 2',
    })
    expect(r.payload.subtitle).toEqual({
      mode: 'off',
      selectedLans: [],
      subtitles: [],
    })
    expect(r.thumbnailUrl).toBe('https://i0.hdslb.com/p2.jpg')
  })

  it('applies target settings to the payload', async () => {
    const r = await resolvePart({
      videoId: 'BV1',
      page: 2,
      cid: null,
      settings: {
        videoQuality: '64',
        audioQuality: '30216',
        subtitle: { mode: 'off', selectedLans: [] },
        danmaku: null,
        outputDir: 'D:/out',
        outputSubdir: '合集',
      },
    })
    expect(r.payload).toMatchObject({
      page: 2,
      quality: 64,
      audioQuality: 30216,
      outputDir: 'D:/out',
      outputSubdir: '合集',
    })
  })

  it("applies the batch panel's soft pick over an off settings default", async () => {
    store.dispatch(setSettings({ defaultSubtitleMode: 'off' }))
    const r = await resolvePart({
      videoId: 'BV1',
      page: 1,
      cid: null,
      settings: {
        videoQuality: null,
        audioQuality: null,
        subtitle: { mode: 'soft', selectedLans: ['*'] },
        danmaku: null,
        outputDir: null,
        outputSubdir: null,
      },
    })
    expect(r.payload.subtitle).toEqual({
      mode: 'soft',
      selectedLans: ['*'],
      subtitles: [],
    })
  })

  it("applies the batch panel's hard pick over a soft settings default", async () => {
    store.dispatch(setSettings({ defaultSubtitleMode: 'soft' }))
    const r = await resolvePart({
      videoId: 'BV1',
      page: 1,
      cid: null,
      settings: {
        videoQuality: null,
        audioQuality: null,
        subtitle: { mode: 'hard', selectedLans: ['en'] },
        danmaku: null,
        outputDir: null,
        outputSubdir: null,
      },
    })
    expect(r.payload.subtitle).toEqual({
      mode: 'hard',
      selectedLans: ['en'],
      subtitles: [],
    })
  })

  it("applies the batch panel's off pick over a soft settings default", async () => {
    store.dispatch(setSettings({ defaultSubtitleMode: 'soft' }))
    const r = await resolvePart({
      videoId: 'BV1',
      page: 1,
      cid: null,
      settings: {
        videoQuality: null,
        audioQuality: null,
        subtitle: { mode: 'off', selectedLans: [] },
        danmaku: null,
        outputDir: null,
        outputSubdir: null,
      },
    })
    expect(r.payload.subtitle).toEqual({
      mode: 'off',
      selectedLans: [],
      subtitles: [],
    })
  })

  it('falls back to the settings subtitle default when the target has no subtitle pick', async () => {
    store.dispatch(setSettings({ defaultSubtitleMode: 'soft' }))
    const r = await resolvePart({
      videoId: 'BV1',
      page: 1,
      cid: null,
      settings: {
        videoQuality: null,
        audioQuality: null,
        subtitle: null,
        danmaku: null,
        outputDir: null,
        outputSubdir: null,
      },
    })
    expect(r.payload.subtitle).toEqual({
      mode: 'soft',
      selectedLans: ['*'],
      subtitles: [],
    })
    expect(r.payload).toMatchObject({
      quality: null,
      audioQuality: null,
      outputDir: null,
      outputSubdir: null,
    })
  })

  it('keeps the list-page defaults when the target has no settings', async () => {
    const r = await resolvePart({ videoId: 'BV1', page: 1, cid: null })
    expect(r.payload).toMatchObject({
      quality: null,
      audioQuality: null,
      outputDir: null,
      outputSubdir: null,
    })
  })

  it("uses the settings' soft default subtitle", async () => {
    store.dispatch(setSettings({ defaultSubtitleMode: 'soft' }))
    const r = await resolvePart({ videoId: 'BV1', page: 1, cid: 100 })
    expect(r.payload.subtitle).toEqual({
      mode: 'soft',
      selectedLans: ['*'],
      subtitles: [],
    })
  })

  it('propagates the batch danmaku target over the settings default', async () => {
    store.dispatch(setSettings({ defaultDanmaku: true }))
    const r = await resolvePart({
      videoId: 'BV1',
      page: 1,
      cid: 100,
      settings: {
        videoQuality: null,
        audioQuality: null,
        subtitle: null,
        danmaku: false,
        outputDir: null,
        outputSubdir: null,
      },
    })
    expect(r.payload.danmaku).toBe(false)
  })

  it("uses the settings' default danmaku when the target has no pick", async () => {
    store.dispatch(setSettings({ defaultDanmaku: true }))
    const r = await resolvePart({ videoId: 'BV1', page: 1, cid: 100 })
    expect(r.payload.danmaku).toBe(true)
  })
})
