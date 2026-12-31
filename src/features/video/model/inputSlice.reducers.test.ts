/**
 * inputSlice reducer suite — gaps not covered by inputSlice.test.ts.
 *
 * The sibling inputSlice.test.ts covers subtitle config, lazy-loaded
 * subtitles/qualities and resetInput. This file covers the
 * selection reducers, whole-state replacement, resolved-info reducers,
 * accordion state, and pendingDownload, against the real singleton
 * store (the established convention).
 */

import { store } from '@/app/store'
import { beforeEach, describe, expect, it } from 'vitest'

import type { PendingDownload } from '@/features/video/types'
import {
  clearPendingDownload,
  clearResolvedInfo,
  closeAllAccordions,
  deselectAll,
  initPartInputs,
  resetInput,
  resetVideoView,
  selectAll,
  selectHasSelectedParts,
  setAccordionOpen,
  setBatchSettings,
  setInput,
  setPartQualities,
  setPendingDownload,
  setResolvedQuality,
  setResolvedSubtitle,
  setUrl,
  updateDanmakuConfig,
  updatePartInputByIndex,
  updatePartSelected,
} from './inputSlice'

function input() {
  return store.getState().input
}

/** Seeds three parts; index 1 starts deselected for selection tests. */
function seedParts() {
  store.dispatch(
    initPartInputs([
      {
        cid: 1,
        page: 1,
        title: 'Part 1',
        videoQuality: '80',
        audioQuality: '30216',
        selected: true,
        duration: 60,
      },
      {
        cid: 2,
        page: 2,
        title: 'Part 2',
        videoQuality: '80',
        audioQuality: '30216',
        selected: false,
        duration: 70,
      },
      {
        cid: 3,
        page: 3,
        title: 'Part 3',
        videoQuality: '80',
        audioQuality: '30216',
        selected: true,
        duration: 80,
      },
    ]),
  )
}

beforeEach(() => {
  store.dispatch(resetInput())
})

describe('whole-state replacement', () => {
  it('setInput replaces the entire input state', () => {
    const next = {
      url: 'https://www.bilibili.com/video/BV1xx411c7XD',
      partInputs: [],
      pendingDownload: { bvid: 'BV1', cid: 1, page: 1 } as PendingDownload,
      batchSettings: {
        videoQuality: null,
        audioQuality: null,
        subtitle: null,
        danmaku: null,
      },
    }

    store.dispatch(setInput(next))
    expect(input()).toEqual(next)
  })

  it('setUrl only touches the url field', () => {
    seedParts()
    store.dispatch(setUrl('https://www.bilibili.com/video/BV1'))
    expect(input().url).toBe('https://www.bilibili.com/video/BV1')
    expect(input().partInputs).toHaveLength(3)
  })
})

describe('part field updates', () => {
  it('updatePartInputByIndex applies only the provided fields', () => {
    seedParts()
    store.dispatch(updatePartInputByIndex({ index: 0, title: 'Renamed' }))
    store.dispatch(updatePartInputByIndex({ index: 0, videoQuality: '116' }))

    expect(input().partInputs[0]).toMatchObject({
      title: 'Renamed',
      videoQuality: '116',
      audioQuality: '30216', // untouched
    })
  })

  it('updatePartInputByIndex ignores out-of-bounds indices', () => {
    seedParts()
    store.dispatch(updatePartInputByIndex({ index: 99, title: 'Ghost' }))
    expect(input().partInputs).toHaveLength(3)
    expect(input().partInputs.every((p) => p.title !== 'Ghost')).toBe(true)
  })

  it('drops id-0 placeholder streams and derives no default from them', () => {
    store.dispatch(
      initPartInputs([
        {
          cid: 1,
          page: 1,
          title: 'Part 1',
          videoQuality: '',
          audioQuality: '',
          selected: true,
          duration: 60,
        },
      ]),
    )
    store.dispatch(
      setPartQualities({
        index: 0,
        videoQualities: [
          { quality: '360p', id: 16 },
          { quality: 'placeholder', id: 0 },
        ],
        audioQualities: [{ quality: 'placeholder', id: 0 }],
      }),
    )

    const part = input().partInputs[0]!
    expect(part.videoQualities?.map((q) => q.id)).toEqual([16])
    expect(part.audioQualities ?? []).toEqual([])
    // The default must come from a real stream, never the placeholder.
    expect(part.videoQuality).toBe('16')
    expect(part.audioQuality).toBe('')
  })

  it('setPartQualities applies the isPreview flag only when provided', () => {
    seedParts()
    store.dispatch(
      setPartQualities({
        index: 0,
        videoQualities: [{ quality: '1080p', id: 80 }],
        audioQualities: [{ quality: '64K', id: 30216 }],
      }),
    )
    expect(input().partInputs[0].isPreview).toBeUndefined()

    store.dispatch(
      setPartQualities({
        index: 0,
        videoQualities: [{ quality: '1080p', id: 80 }],
        audioQualities: [{ quality: '64K', id: 30216 }],
        isPreview: true,
      }),
    )
    expect(input().partInputs[0].isPreview).toBe(true)
  })
})

describe('selection reducers', () => {
  it('updatePartSelected toggles one part', () => {
    seedParts()
    store.dispatch(updatePartSelected({ index: 1, selected: true }))
    store.dispatch(updatePartSelected({ index: 0, selected: false }))

    expect(input().partInputs.map((p) => p.selected)).toEqual([
      false,
      true,
      true,
    ])
  })

  it('selectAll and deselectAll flip every part', () => {
    seedParts()
    store.dispatch(deselectAll())
    expect(input().partInputs.every((p) => !p.selected)).toBe(true)

    store.dispatch(selectAll())
    expect(input().partInputs.every((p) => p.selected)).toBe(true)
  })

  it('selectHasSelectedParts reflects the current selection', () => {
    expect(selectHasSelectedParts(store.getState())).toBe(false)

    seedParts()
    expect(selectHasSelectedParts(store.getState())).toBe(true)

    store.dispatch(deselectAll())
    expect(selectHasSelectedParts(store.getState())).toBe(false)
  })
})

describe('pendingDownload', () => {
  it('round-trips a pending download from watch history navigation', () => {
    const pending: PendingDownload = { bvid: 'BV1xx411c7XD', cid: 123, page: 2 }
    store.dispatch(setPendingDownload(pending))
    expect(input().pendingDownload).toEqual(pending)

    store.dispatch(clearPendingDownload())
    expect(input().pendingDownload).toBeNull()
  })
})

describe('accordion state', () => {
  it('persists per-part open state and closes all at once', () => {
    seedParts()
    store.dispatch(setAccordionOpen({ index: 0, open: true }))
    store.dispatch(setAccordionOpen({ index: 2, open: true }))

    expect(input().partInputs.map((p) => p.accordionOpen)).toEqual([
      true,
      undefined,
      true,
    ])

    store.dispatch(closeAllAccordions())
    expect(input().partInputs.every((p) => p.accordionOpen === false)).toBe(
      true,
    )
  })
})

describe('resolved info reducers', () => {
  it('setResolvedQuality maps page (1-based) to index and stores the rest', () => {
    seedParts()
    store.dispatch(
      setResolvedQuality({
        page: 2,
        videoQuality: 80,
        videoQualityFallback: true,
        videoCodecid: 7,
        videoCodecFallback: false,
        audioQuality: 30216,
        audioQualityFallback: false,
        audioAbsent: false,
        isPreview: null,
      }),
    )

    expect(input().partInputs[1].resolvedQuality).toEqual({
      videoQuality: 80,
      videoQualityFallback: true,
      videoCodecid: 7,
      videoCodecFallback: false,
      audioQuality: 30216,
      audioQualityFallback: false,
      audioAbsent: false,
      isPreview: null,
    })
    expect(input().partInputs[1].isPreview).toBeUndefined()
  })

  it('setResolvedQuality applies isPreview only when non-null', () => {
    seedParts()
    store.dispatch(
      setResolvedQuality({
        page: 1,
        videoQuality: 80,
        videoQualityFallback: false,
        videoCodecid: 7,
        videoCodecFallback: false,
        audioQuality: null,
        audioQualityFallback: false,
        audioAbsent: false,
        isPreview: true,
      }),
    )
    expect(input().partInputs[0].isPreview).toBe(true)
  })

  it('setResolvedQuality ignores unknown pages', () => {
    seedParts()
    store.dispatch(
      setResolvedQuality({
        page: 99,
        videoQuality: 80,
        videoQualityFallback: false,
        videoCodecid: 7,
        videoCodecFallback: false,
        audioQuality: null,
        audioQualityFallback: false,
        audioAbsent: false,
        isPreview: false,
      }),
    )
    expect(
      input().partInputs.every((p) => p.resolvedQuality === undefined),
    ).toBe(true)
  })

  it('setResolvedSubtitle stores mode and labels without the page', () => {
    seedParts()
    store.dispatch(
      setResolvedSubtitle({
        page: 3,
        subtitleMode: 'soft',
        subtitleLanguageLabels: ['zh-CN', 'en'],
        danmakuBurnedIn: true,
      }),
    )

    expect(input().partInputs[2].resolvedSubtitle).toEqual({
      subtitleMode: 'soft',
      subtitleLanguageLabels: ['zh-CN', 'en'],
      danmakuBurnedIn: true,
    })
  })

  it('clearResolvedInfo clears only the selected parts', () => {
    seedParts()
    // index 1 is deselected in the fixture — its info must survive
    const pages = [1, 2, 3]
    pages.forEach((page) => {
      store.dispatch(
        setResolvedSubtitle({
          page,
          subtitleMode: 'off',
          subtitleLanguageLabels: [],
          danmakuBurnedIn: false,
        }),
      )
    })

    store.dispatch(clearResolvedInfo())

    expect(input().partInputs[0].resolvedSubtitle).toBeUndefined()
    expect(input().partInputs[2].resolvedSubtitle).toBeUndefined()
    expect(input().partInputs[1].resolvedSubtitle).toEqual({
      subtitleMode: 'off',
      subtitleLanguageLabels: [],
      danmakuBurnedIn: false,
    })
  })
})

describe('danmaku', () => {
  it('updateDanmakuConfig sets the value and marks explicit', () => {
    seedParts()
    store.dispatch(
      updateDanmakuConfig({ index: 0, value: true, explicit: true }),
    )
    expect(input().partInputs[0]).toMatchObject({
      danmaku: true,
      danmakuExplicit: true,
    })
  })

  it('setBatchSettings stores the danmaku target', () => {
    store.dispatch(setBatchSettings({ danmaku: true }))
    expect(input().batchSettings.danmaku).toBe(true)
    store.dispatch(setBatchSettings({ danmaku: null }))
    expect(input().batchSettings.danmaku).toBeNull()
  })

  it('updateDanmakuConfig without explicit leaves the explicit flag untouched', () => {
    seedParts()
    store.dispatch(
      updateDanmakuConfig({ index: 0, value: true, explicit: true }),
    )
    store.dispatch(updateDanmakuConfig({ index: 0, value: false }))
    expect(input().partInputs[0]).toMatchObject({
      danmaku: false,
      danmakuExplicit: true,
    })
  })

  it('updateDanmakuConfig ignores an out-of-range index', () => {
    seedParts()
    store.dispatch(
      updateDanmakuConfig({ index: 9, value: true, explicit: true }),
    )
    expect(input().partInputs.every((p) => p.danmaku === false)).toBe(true)
  })
})

describe('resetVideoView', () => {
  it('clears the loaded video view but preserves pendingDownload', () => {
    seedParts()
    store.dispatch(setUrl('https://www.bilibili.com/video/BV1test'))
    store.dispatch(setInput({ ...input(), outputDirOverride: '/tmp/out' }))
    store.dispatch(setPendingDownload({ bvid: 'BV1test', cid: 1, page: 2 }))

    store.dispatch(resetVideoView())

    const state = input()
    // History navigation landed on the empty entry: the loaded video's
    // view state is dropped so the hero can show.
    expect(state.url).toBe('')
    expect(state.partInputs).toHaveLength(0)
    expect(state.batchSettings).toEqual({
      videoQuality: null,
      audioQuality: null,
      subtitle: null,
      danmaku: null,
    })
    expect(state.outputDirOverride).toBeNull()
    // pendingDownload owns the next fetch — it does not belong to the
    // cleared video.
    expect(state.pendingDownload).toEqual({ bvid: 'BV1test', cid: 1, page: 2 })
  })
})
