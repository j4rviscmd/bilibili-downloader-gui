import type { PartInput } from '@/features/video/types'
import { describe, expect, it } from 'vitest'
import { buildEnqueuePart, type EnqueuePartContext } from './buildEnqueuePart'
import { TITLE_MAX_LENGTH } from './formSchema'

const makeInput = (o: Partial<PartInput> = {}): PartInput => ({
  cid: 100,
  page: 1,
  title: 'Title',
  videoQuality: '',
  audioQuality: '',
  selected: true,
  duration: 60,
  thumbnailUrl: 'https://i0.hdslb.com/thumb.jpg',
  subtitle: { mode: 'off', selectedLans: [] },
  danmaku: false,
  ...o,
})

const ctx = {
  videoId: 'BV1',
  epId: null,
  outputDir: null,
  batch: {
    videoQuality: null,
    audioQuality: null,
    subtitle: null,
    danmaku: null,
  },
}
const payloadQuality = (
  pi: Partial<PartInput>,
  batch: EnqueuePartContext['batch'] = ctx.batch,
) => buildEnqueuePart(makeInput(pi), 1, { ...ctx, batch }).payload

describe('buildEnqueuePart', () => {
  describe('title', () => {
    const title = (t: string) =>
      buildEnqueuePart(makeInput({ title: t }), 1, ctx).title

    it('trims an over-cap title and strips trailing dots and whitespace', () => {
      expect(title(`${'x'.repeat(96)}....yyyyy `)).toBe('x'.repeat(96))
    })

    it('drops a surrogate pair split by the cut', () => {
      expect(title('x'.repeat(99) + '\u{1F600}')).toBe('x'.repeat(99))
    })

    it('keeps a title within the cap', () => {
      expect(title('x'.repeat(TITLE_MAX_LENGTH))).toBe(
        'x'.repeat(TITLE_MAX_LENGTH),
      )
    })

    it('falls back to P{page} when the strip empties the title', () => {
      const spec = buildEnqueuePart(
        makeInput({ title: '.'.repeat(101), page: 3 }),
        1,
        ctx,
      )
      expect(spec.title).toBe('P3')
      expect(spec.payload.filename).toBe('P3')
    })
  })

  it('maps empty qualities to null', () => {
    expect(payloadQuality({})).toMatchObject({
      quality: null,
      audioQuality: null,
    })
  })

  it('prefers an explicit per-part quality over the batch value', () => {
    const batch = { ...ctx.batch, videoQuality: '80', audioQuality: '30216' }
    expect(
      payloadQuality(
        {
          videoQuality: '64',
          audioQuality: '30232',
          videoQualityExplicit: true,
          audioQualityExplicit: true,
        },
        batch,
      ),
    ).toMatchObject({ quality: 64, audioQuality: 30232 })
  })

  it('prefers the batch value over a non-explicit part quality', () => {
    const batch = { ...ctx.batch, videoQuality: '80', audioQuality: '30216' }
    expect(
      payloadQuality({ videoQuality: '64', audioQuality: '30232' }, batch),
    ).toMatchObject({
      quality: 80,
      audioQuality: 30216,
    })
  })

  it('keeps the part quality when the batch value is unset', () => {
    expect(
      payloadQuality({ videoQuality: '64', audioQuality: '30232' }),
    ).toMatchObject({
      quality: 64,
      audioQuality: 30232,
    })
  })

  it('prefers an explicit per-part danmaku over the batch value', () => {
    expect(
      payloadQuality(
        { danmaku: false, danmakuExplicit: true },
        { ...ctx.batch, danmaku: true },
      ).danmaku,
    ).toBe(false)
  })

  it('prefers the batch danmaku over a non-explicit part value', () => {
    expect(
      payloadQuality({ danmaku: false }, { ...ctx.batch, danmaku: true })
        .danmaku,
    ).toBe(true)
  })

  it('keeps the part danmaku when the batch value is unset', () => {
    expect(payloadQuality({ danmaku: true }).danmaku).toBe(true)
    expect(payloadQuality({ danmaku: false }).danmaku).toBe(false)
  })

  it('passes unfetched soft subtitles through with the selected languages', () => {
    const { subtitle } = payloadQuality({
      subtitle: { mode: 'soft', selectedLans: ['*'] },
    })
    expect(subtitle).toEqual({
      mode: 'soft',
      selectedLans: ['*'],
      subtitles: [],
    })
  })

  it('clears selected languages when subtitles are off', () => {
    const { subtitle } = payloadQuality({
      subtitle: { mode: 'off', selectedLans: [] },
    })
    expect(subtitle).toEqual({ mode: 'off', selectedLans: [], subtitles: [] })
  })

  it('carries the context fields into the payload', () => {
    const spec = buildEnqueuePart(makeInput(), 2, {
      ...ctx,
      outputDir: '/tmp/out',
      epId: 7,
    })
    expect(spec.partIndex).toBe(2)
    expect(spec.payload).toMatchObject({
      outputDir: '/tmp/out',
      epId: 7,
      ownerName: null,
      videoId: 'BV1',
    })
    expect(spec.expectedStages).toEqual({ audioStage: true, mergeStage: true })
  })
})
