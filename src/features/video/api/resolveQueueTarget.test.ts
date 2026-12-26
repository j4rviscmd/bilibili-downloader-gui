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
    const r = await resolveQueueTarget({ videoId: 'BV1', page: 1, cid: 200 })
    expect(r.cid).toBe(200)
    expect(r.payload).toMatchObject({ cid: 200, page: 2 })
    expect(r.title).toBe('Video - Part 2')
  })

  it('picks the part whose page matches when cid is null', async () => {
    const r = await resolveQueueTarget({ videoId: 'BV1', page: 2, cid: null })
    expect(r.cid).toBe(200)
    expect(r.payload.cid).toBe(200)
  })

  it('rejects with ERR::PART_NOT_FOUND when no part matches', async () => {
    await expect(
      resolveQueueTarget({ videoId: 'BV1', page: 9, cid: null }),
    ).rejects.toThrow(/ERR::PART_NOT_FOUND/)
  })

  it('propagates a view API failure', async () => {
    mockInvoke.mockRejectedValue('ERR::VIDEO_NOT_FOUND')
    await expect(
      resolveQueueTarget({ videoId: 'BV-fresh', page: 1, cid: null }),
    ).rejects.toContain('ERR::VIDEO_NOT_FOUND')
  })

  it('builds an auto-quality payload with the settings default subtitle', async () => {
    const r = await resolveQueueTarget({ videoId: 'BV1', page: 2, cid: 200 })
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

  it("uses the settings' soft default subtitle", async () => {
    store.dispatch(setSettings({ defaultSubtitleMode: 'soft' }))
    const r = await resolveQueueTarget({ videoId: 'BV1', page: 1, cid: 100 })
    expect(r.payload.subtitle).toEqual({
      mode: 'soft',
      selectedLans: ['*'],
      subtitles: [],
    })
  })
})
