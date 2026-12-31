import { store } from '@/app/store'
import { videoApi } from '@/features/video'
import { toast } from '@/shared/ui/toast'
import { mockInvoke, renderHookWithStore } from '@/test/test-utils'
import { open } from '@tauri-apps/plugin-dialog'
import { act } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useSubtitleExport } from './useSubtitleExport'

vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

const VIDEO = {
  title: 'T',
  bvid: 'BV1',
  isLimitedQuality: false,
  contentType: 'video',
  parts: [
    { cid: 11, page: 1, part: 'P1', defaultTitle: 'T P1', duration: 120 },
    { cid: 12, page: 2, part: 'P2', defaultTitle: 'T P2', duration: 80 },
  ],
}

const VIDEO_2 = {
  ...VIDEO,
  title: 'T2',
  bvid: 'BV2',
  parts: [
    { cid: 21, page: 1, part: 'Q1', defaultTitle: 'T2 Q1', duration: 30 },
  ],
}

const SUBS_P1 = [
  { lan: 'zh-CN', lanDoc: '中文', isAi: true, subtitleUrl: '//cdn/zh.json' },
  { lan: 'en', lanDoc: 'English', isAi: false, subtitleUrl: '//cdn/en.json' },
]

type Stub = {
  video?: unknown
  subsByCid?: Record<number, unknown[] | Error>
  exportFail?: Record<string, string>
}

function stubInvoke(stub: Stub = {}) {
  mockInvoke.mockImplementation(
    (cmd: string, args: Record<string, unknown>) => {
      if (cmd === 'fetch_video_info') {
        return stub.video instanceof Error
          ? Promise.reject(stub.video.message)
          : Promise.resolve(stub.video ?? VIDEO)
      }
      if (cmd === 'fetch_subtitles_for_part') {
        const listed = stub.subsByCid?.[Number(args.cid)]
        if (listed instanceof Error) return Promise.reject(listed.message)
        return Promise.resolve(listed ?? [])
      }
      if (cmd === 'export_subtitle') {
        const failure = stub.exportFail?.[String(args.fileName)]
        return failure
          ? Promise.reject(failure)
          : Promise.resolve(`C:\\out\\${String(args.fileName)}`)
      }
      return Promise.resolve(undefined)
    },
  )
}

function exportFileNames(): string[] {
  return mockInvoke.mock.calls
    .filter((call) => call[0] === 'export_subtitle')
    .map((call) => String((call[1] as Record<string, unknown>).fileName))
}

type Loaded = {
  setUrl: (url: string) => void
  handleLoad: () => Promise<void>
}

async function load(
  result: { current: Loaded },
  url = 'https://www.bilibili.com/video/BV1',
) {
  await act(async () => {
    result.current.setUrl(url)
  })
  await act(async () => {
    await result.current.handleLoad()
  })
}

function stubPendingVideo() {
  const pending: {
    resolve: (video: unknown) => void
    reject: (reason: string) => void
  }[] = []
  mockInvoke.mockImplementation((cmd: string) => {
    if (cmd === 'fetch_video_info') {
      return new Promise((resolve, reject) => pending.push({ resolve, reject }))
    }
    return Promise.resolve([])
  })
  return pending
}

beforeEach(() => {
  store.dispatch(videoApi.util.resetApiState())
  mockInvoke.mockReset()
  vi.mocked(open).mockResolvedValue(null)
  vi.mocked(toast.success).mockClear()
  vi.mocked(toast.error).mockClear()
})

describe('useSubtitleExport', () => {
  it('loads the video and every part with all languages selected', async () => {
    stubInvoke({ subsByCid: { 11: SUBS_P1 } })
    const { result, store } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    expect(result.current.loadStatus).toBe('ready')
    expect(result.current.videoTitle).toBe('T')
    const [p1, p2] = result.current.parts
    expect(p1.subtitlesStatus).toBe('loaded')
    expect(p1.selectedLans).toEqual(['zh-CN', 'en'])
    expect(p2.subtitlesStatus).toBe('loaded')
    expect(p2.selected).toBe(false)
    expect(result.current.outputDir).toBe(
      store.getState().settings.dlOutputPath,
    )
  })

  it('reports login required instead of no subtitles and can retry', async () => {
    let fail = true
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === 'fetch_video_info') return Promise.resolve(VIDEO)
      if (cmd === 'fetch_subtitles_for_part') {
        return fail
          ? Promise.reject('ERR::SUBTITLE_LOGIN_REQUIRED')
          : Promise.resolve(SUBS_P1)
      }
      return Promise.resolve(undefined)
    })
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    expect(result.current.parts[0].subtitlesStatus).toBe('error')
    expect(result.current.parts[0].subtitlesErrorKey).toBe(
      'video.subtitle_login_required',
    )
    fail = false
    await act(async () => {
      await result.current.retrySubtitles(11)
    })
    expect(result.current.parts[0].subtitlesStatus).toBe('loaded')
    expect(result.current.parts[0].selectedLans).toEqual(['zh-CN', 'en'])
  })

  it('rejects an unsupported URL', async () => {
    stubInvoke()
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result, 'https://example.com/x')
    expect(result.current.loadStatus).toBe('error')
    expect(result.current.loadError).toBe(
      'validation.video.url.subtitle_format',
    )
    expect(
      mockInvoke.mock.calls.some((call) => call[0] === 'fetch_video_info'),
    ).toBe(false)
  })

  it('expands a b23.tv short URL before extracting the id', async () => {
    stubInvoke()
    const base =
      mockInvoke.getMockImplementation() ?? (() => Promise.resolve(undefined))
    mockInvoke.mockImplementation(
      (cmd: string, args: Record<string, unknown>) =>
        cmd === 'expand_short_url'
          ? Promise.resolve('https://www.bilibili.com/video/BV1')
          : base(cmd, args),
    )
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result, 'https://b23.tv/abc')
    expect(result.current.loadStatus).toBe('ready')
    expect(result.current.videoTitle).toBe('T')
    expect(mockInvoke.mock.calls).toContainEqual([
      'expand_short_url',
      { url: 'https://b23.tv/abc' },
    ])
  })

  it('ignores a stale load when a newer URL is loaded', async () => {
    let resolveStale: (subs: unknown[]) => void = () => undefined
    mockInvoke.mockImplementation(
      (cmd: string, args: Record<string, unknown>) => {
        if (cmd === 'fetch_video_info') {
          return Promise.resolve(args.videoId === 'BV2' ? VIDEO_2 : VIDEO)
        }
        if (cmd === 'fetch_subtitles_for_part') {
          if (args.cid === 11) {
            return new Promise((resolve) => {
              resolveStale = resolve
            })
          }
          if (args.cid === 21) return Promise.resolve(SUBS_P1)
          return Promise.resolve([])
        }
        return Promise.resolve(undefined)
      },
    )
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await act(async () => {
      result.current.setUrl('https://www.bilibili.com/video/BV1')
    })
    let firstLoad: Promise<void> | undefined
    act(() => {
      firstLoad = result.current.handleLoad()
    })
    await load(result, 'https://www.bilibili.com/video/BV2')
    await act(async () => {
      resolveStale(SUBS_P1)
      await firstLoad
    })
    expect(result.current.videoTitle).toBe('T2')
    expect(result.current.parts.map((p) => p.cid)).toEqual([21])
  })

  it('saves each selected language and records per-file results', async () => {
    stubInvoke({
      subsByCid: { 11: SUBS_P1 },
      exportFail: { 'T P1.en.srt': 'ERR::FILE_EXISTS' },
    })
    const { result, store } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    await act(async () => {
      await result.current.handleSave()
    })
    expect(result.current.results['11:zh-CN']).toEqual({
      status: 'saved',
      path: 'C:\\out\\T P1.zh-CN.srt',
    })
    expect(result.current.results['11:en'].status).toBe('failed')
    expect(result.current.results['11:en'].error).toBe('video.file_exists')
    expect(result.current.savedCount).toBe(1)
    expect(result.current.failedCount).toBe(1)
    expect(result.current.saveStatus).toBe('done')
    expect(toast.success).toHaveBeenCalledWith('subtitleExport.summary_mixed')
    expect(result.current.summary).toBe('subtitleExport.summary_mixed')
    const firstCall = mockInvoke.mock.calls.find(
      (call) => call[0] === 'export_subtitle',
    )?.[1]
    expect(firstCall).toEqual({
      outputDir: store.getState().settings.dlOutputPath,
      subtitleUrl: '//cdn/zh.json',
      fileName: 'T P1.zh-CN.srt',
      maxDurationSecs: 120,
    })
  })

  it('retries only unsaved items on the next save', async () => {
    const stub: Stub = {
      subsByCid: { 11: SUBS_P1 },
      exportFail: { 'T P1.en.srt': 'ERR::FILE_EXISTS' },
    }
    stubInvoke(stub)
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    await act(async () => {
      await result.current.handleSave()
    })
    stub.exportFail = {}
    await act(async () => {
      await result.current.handleSave()
    })
    expect(exportFileNames()).toEqual([
      'T P1.zh-CN.srt',
      'T P1.en.srt',
      'T P1.en.srt',
    ])
    expect(result.current.savedCount).toBe(2)
    expect(result.current.canSave).toBe(false)
    expect(toast.success).toHaveBeenLastCalledWith(
      'subtitleExport.summary_saved',
    )
    expect(result.current.summary).toBe('subtitleExport.summary_saved')
  })

  it('keeps save disabled until every part list has loaded', async () => {
    let resolveSecond: (subs: unknown[]) => void = () => undefined
    mockInvoke.mockImplementation(
      (cmd: string, args: Record<string, unknown>) => {
        if (cmd === 'fetch_video_info') return Promise.resolve(VIDEO)
        if (cmd === 'fetch_subtitles_for_part') {
          if (args.cid === 11) return Promise.resolve(SUBS_P1)
          return new Promise((resolve) => {
            resolveSecond = resolve
          })
        }
        return Promise.resolve(undefined)
      },
    )
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await act(async () => {
      result.current.setUrl('https://www.bilibili.com/video/BV1')
    })
    let loading: Promise<void> | undefined
    await act(async () => {
      loading = result.current.handleLoad()
    })
    expect(result.current.parts[0].subtitlesStatus).toBe('loaded')
    expect(result.current.parts[1].subtitlesStatus).toBe('loading')
    expect(result.current.canSave).toBe(false)
    await act(async () => {
      resolveSecond([])
      await loading
    })
    expect(result.current.canSave).toBe(true)
  })

  it('clears the previous video when the new URL is rejected', async () => {
    stubInvoke({ subsByCid: { 11: SUBS_P1 } })
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    expect(result.current.parts).toHaveLength(2)
    await load(result, 'https://example.com/x')
    expect(result.current.loadStatus).toBe('error')
    expect(result.current.videoTitle).toBeNull()
    expect(result.current.parts).toHaveLength(0)
    expect(result.current.canSave).toBe(false)
  })

  it('toggling a part toggles all its languages', async () => {
    stubInvoke({ subsByCid: { 11: SUBS_P1 } })
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    act(() => result.current.togglePart(11))
    expect(result.current.parts[0].selected).toBe(false)
    expect(result.current.parts[0].selectedLans).toEqual([])
    act(() => result.current.toggleLan(11, 'en'))
    expect(result.current.parts[0].selected).toBe(true)
    expect(result.current.parts[0].selectedLans).toEqual(['en'])
    act(() => result.current.togglePart(11))
    expect(result.current.parts[0].selected).toBe(false)
    act(() => result.current.togglePart(11))
    expect(result.current.parts[0].selected).toBe(true)
    expect(result.current.parts[0].selectedLans).toEqual(['zh-CN', 'en'])
  })

  it('clears saved results when the output directory changes', async () => {
    stubInvoke({ subsByCid: { 11: SUBS_P1 } })
    const { result, store } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    await act(async () => {
      await result.current.handleSave()
    })
    expect(result.current.savedCount).toBe(2)
    expect(result.current.canSave).toBe(false)
    vi.mocked(open).mockResolvedValue('/tmp/out')
    await act(async () => {
      await result.current.handlePickOutputDir()
    })
    expect(result.current.outputDir).toBe('/tmp/out')
    expect(result.current.savedCount).toBe(0)
    expect(result.current.canSave).toBe(true)
    act(() => result.current.handleResetOutputDir())
    expect(result.current.outputDir).toBe(
      store.getState().settings.dlOutputPath,
    )
    expect(result.current.savedCount).toBe(0)
  })

  it('discards an in-flight save when the output directory changes', async () => {
    // Repo tsconfig lib predates ES2024, so Promise.withResolvers is
    // unavailable; the executor form stores the resolver instead.
    let resolveGate!: (path: string) => void
    const gate = new Promise<string>((resolve) => {
      resolveGate = resolve
    })
    mockInvoke.mockImplementation(
      (cmd: string, args: Record<string, unknown>) => {
        if (cmd === 'fetch_video_info') return Promise.resolve(VIDEO)
        if (cmd === 'fetch_subtitles_for_part') {
          return Promise.resolve(Number(args.cid) === 11 ? SUBS_P1 : [])
        }
        if (cmd === 'export_subtitle') return gate
        return Promise.resolve(undefined)
      },
    )
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    let saving!: Promise<void>
    act(() => {
      saving = result.current.handleSave()
    })
    expect(result.current.saveStatus).toBe('saving')
    vi.mocked(open).mockResolvedValue('/tmp/out')
    await act(async () => {
      await result.current.handlePickOutputDir()
    })
    await act(async () => {
      resolveGate('C:\\out\\T P1.zh-CN.srt')
      await saving
    })
    expect(result.current.savedCount).toBe(0)
    expect(result.current.summary).toBeNull()
    expect(result.current.saveStatus).toBe('done')
  })

  it('picking an output dir overrides the default and reset restores it', async () => {
    stubInvoke({ subsByCid: { 11: SUBS_P1 } })
    vi.mocked(open).mockResolvedValue('/tmp/out')
    const { result, store } = renderHookWithStore(() => useSubtitleExport())
    const original = store.getState().settings.dlOutputPath
    await act(async () => {
      await result.current.handlePickOutputDir()
    })
    expect(result.current.outputDir).toBe('/tmp/out')
    expect(result.current.outputDirOverridden).toBe(true)
    act(() => result.current.handleResetOutputDir())
    expect(result.current.outputDir).toBe(original)
    expect(result.current.outputDirOverridden).toBe(false)
  })

  it('deselecting the last language deselects the part and saving skips it', async () => {
    stubInvoke({ subsByCid: { 11: SUBS_P1 } })
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    act(() => result.current.toggleLan(11, 'zh-CN'))
    expect(result.current.parts[0].selectedLans).toEqual(['en'])
    expect(result.current.parts[0].selected).toBe(true)
    act(() => result.current.toggleLan(11, 'en'))
    expect(result.current.parts[0].selectedLans).toEqual([])
    expect(result.current.parts[0].selected).toBe(false)
    expect(result.current.canSave).toBe(false)
    await act(async () => {
      await result.current.handleSave()
    })
    expect(exportFileNames()).toEqual([])
    expect(result.current.saveStatus).toBe('idle')
    act(() => result.current.toggleLan(11, 'en'))
    expect(result.current.parts[0].selectedLans).toEqual(['en'])
    expect(result.current.parts[0].selected).toBe(true)
    expect(result.current.canSave).toBe(true)
    await act(async () => {
      await result.current.handleSave()
    })
    expect(exportFileNames()).toEqual(['T P1.en.srt'])
    expect(result.current.results['11:en'].status).toBe('saved')
  })

  it('reset restores the idle state and the default output dir', async () => {
    stubInvoke({ subsByCid: { 11: SUBS_P1 } })
    vi.mocked(open).mockResolvedValue('/tmp/out')
    const { result, store } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    await act(async () => {
      await result.current.handlePickOutputDir()
    })
    await act(async () => {
      await result.current.handleSave()
    })
    expect(result.current.savedCount).toBe(2)
    await load(result, 'https://example.com/x')
    expect(result.current.loadStatus).toBe('error')
    expect(result.current.outputDir).toBe('/tmp/out')
    act(() => result.current.reset())
    expect(result.current.url).toBe('')
    expect(result.current.loadStatus).toBe('idle')
    expect(result.current.loadError).toBeNull()
    expect(result.current.videoTitle).toBeNull()
    expect(result.current.parts).toEqual([])
    expect(result.current.results).toEqual({})
    expect(result.current.saveStatus).toBe('idle')
    expect(result.current.savedCount).toBe(0)
    expect(result.current.failedCount).toBe(0)
    expect(result.current.canSave).toBe(false)
    expect(result.current.outputDir).toBe(
      store.getState().settings.dlOutputPath,
    )
    expect(result.current.outputDirOverridden).toBe(false)
  })

  it('reset during a load discards the late video', async () => {
    const pending = stubPendingVideo()
    const { result } = renderHookWithStore(() => useSubtitleExport())
    let loading: Promise<void> | undefined
    await act(async () => {
      result.current.setUrl('https://www.bilibili.com/video/BV1')
    })
    await act(async () => {
      loading = result.current.handleLoad()
    })
    expect(result.current.loadStatus).toBe('loading')
    act(() => result.current.reset())
    expect(result.current.loadStatus).toBe('idle')
    await act(async () => {
      pending[0].resolve(VIDEO)
      await loading
    })
    expect(result.current.loadStatus).toBe('idle')
    expect(result.current.videoTitle).toBeNull()
    expect(result.current.parts).toEqual([])
    expect(result.current.canSave).toBe(false)
  })

  it('reset during a load discards a late failure', async () => {
    const pending = stubPendingVideo()
    const { result } = renderHookWithStore(() => useSubtitleExport())
    let loading: Promise<void> | undefined
    await act(async () => {
      result.current.setUrl('https://www.bilibili.com/video/BV1')
    })
    await act(async () => {
      loading = result.current.handleLoad()
    })
    act(() => result.current.reset())
    await act(async () => {
      pending[0].reject('ERR::VIDEO_NOT_FOUND')
      await loading
    })
    expect(result.current.loadStatus).toBe('idle')
    expect(result.current.loadError).toBeNull()
  })

  it('reports a subtitle list failure other than login required and can retry', async () => {
    const stub: Stub = {
      subsByCid: { 11: new Error('boom'), 12: new Error('boom') },
    }
    stubInvoke(stub)
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    expect(result.current.loadStatus).toBe('ready')
    expect(result.current.parts.map((p) => p.subtitlesStatus)).toEqual([
      'error',
      'error',
    ])
    expect(result.current.parts[0].subtitlesErrorKey).toBe(
      'subtitleExport.subtitlesLoadFailed',
    )
    expect(result.current.canSave).toBe(false)
    stub.subsByCid = { 11: SUBS_P1, 12: new Error('boom') }
    await act(async () => {
      await result.current.retrySubtitles(11)
    })
    expect(result.current.parts[0]).toMatchObject({
      subtitlesStatus: 'loaded',
      subtitlesErrorKey: null,
      selectedLans: ['zh-CN', 'en'],
    })
    expect(result.current.parts[1].subtitlesStatus).toBe('error')
  })

  it('maps a video fetch failure to its message', async () => {
    stubInvoke({ video: new Error('ERR::VIDEO_NOT_FOUND') })
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    expect(result.current.loadStatus).toBe('error')
    expect(result.current.loadError).toBe('video.video_not_found')
    expect(result.current.parts).toEqual([])
    expect(
      mockInvoke.mock.calls.some(
        (call) => call[0] === 'fetch_subtitles_for_part',
      ),
    ).toBe(false)
  })

  it('falls back to the generic message for an unmapped video fetch failure', async () => {
    stubInvoke({ video: new Error('ERR::TELEPORT_OVERLOAD') })
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    expect(result.current.loadStatus).toBe('error')
    expect(result.current.loadError).toBe('subtitleExport.loadFailed')
  })

  it('maps export errors to their messages and passes unknown ones through', async () => {
    stubInvoke({
      subsByCid: { 11: SUBS_P1, 12: [SUBS_P1[0]] },
      exportFail: {
        'T P1.zh-CN.srt': 'ERR::SUBTITLE_EXPORT_OUTPUT_DIR_INVALID',
        'T P1.en.srt': 'ERR::SUBTITLE_EXPORT_INVALID_FILE_NAME',
        'T P2.zh-CN.srt': 'Failed after 3 retries for C:\\out\\T P2.zh-CN.srt',
      },
    })
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    await act(async () => {
      await result.current.handleSave()
    })
    expect(result.current.results['11:zh-CN'].error).toBe(
      'subtitleExport.error.outputDirInvalid',
    )
    expect(result.current.results['11:en'].error).toBe(
      'subtitleExport.error.invalidFileName',
    )
    expect(result.current.results['12:zh-CN'].error).toBe(
      'Failed after 3 retries for C:\\out\\T P2.zh-CN.srt',
    )
    expect(result.current.savedCount).toBe(0)
    expect(result.current.failedCount).toBe(3)
    expect(result.current.saveStatus).toBe('done')
    expect(toast.error).toHaveBeenCalledWith('subtitleExport.summary_failed')
    expect(toast.success).not.toHaveBeenCalled()
    expect(result.current.summary).toBe('subtitleExport.summary_failed')
  })

  it('opens the output folder once something is saved', async () => {
    stubInvoke({ subsByCid: { 11: SUBS_P1 } })
    const { result, store } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    await act(async () => {
      await result.current.handleSave()
    })
    expect(result.current.savedCount).toBe(2)
    await act(async () => {
      await result.current.handleReveal()
    })
    expect(mockInvoke).toHaveBeenCalledWith('open_file', {
      path: store.getState().settings.dlOutputPath,
    })
  })

  it('reports when the output folder cannot be opened', async () => {
    stubInvoke({ subsByCid: { 11: SUBS_P1 } })
    const base =
      mockInvoke.getMockImplementation() ?? (() => Promise.resolve(undefined))
    mockInvoke.mockImplementation(
      (cmd: string, args: Record<string, unknown>) =>
        cmd === 'open_file' ? Promise.reject('not found') : base(cmd, args),
    )
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result)
    await act(async () => {
      await result.current.handleReveal()
    })
    expect(toast.error).toHaveBeenCalledWith('subtitleExport.error.openFolder')
  })

  it('reports a short URL that cannot be expanded', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'expand_short_url' ? Promise.reject('boom') : Promise.resolve([]),
    )
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result, 'https://b23.tv/abc')
    expect(result.current.loadStatus).toBe('error')
    expect(result.current.loadError).toBe(
      'validation.video.url.short_url_expand_failed',
    )
    expect(
      mockInvoke.mock.calls.some((call) => call[0] === 'fetch_video_info'),
    ).toBe(false)
  })

  it('loads a bangumi URL through fetch_bangumi_info', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_bangumi_info'
        ? Promise.resolve(VIDEO)
        : Promise.resolve([]),
    )
    const { result } = renderHookWithStore(() => useSubtitleExport())
    await load(result, 'https://www.bilibili.com/bangumi/play/ep3051843')
    expect(result.current.loadStatus).toBe('ready')
    expect(result.current.videoTitle).toBe('T')
    expect(mockInvoke.mock.calls).toContainEqual([
      'fetch_bangumi_info',
      { epId: 3051843 },
    ])
    expect(mockInvoke.mock.calls).toContainEqual([
      'fetch_subtitles_for_part',
      { bvid: 'BV1', cid: 11 },
    ])
  })
})
