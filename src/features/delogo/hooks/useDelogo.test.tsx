import { toast } from '@/shared/ui/toast'
import {
  emitTauriEvent,
  mockInvoke,
  renderHookWithStore,
} from '@/test/test-utils'
import { open, save } from '@tauri-apps/plugin-dialog'
import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useDelogo, type UseDelogoResult } from './useDelogo'

vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

const createObjectURL = vi.fn<() => string>()
const revokeObjectURL = vi.fn()
const FRAME_URLS = ['blob:1', 'blob:2', 'blob:3']

type FrameResolver = (buffer: ArrayBuffer) => void

function stubInvoke(duration: number | null): FrameResolver[] {
  const resolvers: FrameResolver[] = []
  mockInvoke.mockImplementation((cmd: string) => {
    if (cmd === 'probe_video_duration') return Promise.resolve(duration)
    if (cmd === 'extract_video_frame') {
      return new Promise<ArrayBuffer>((resolve) => {
        resolvers.push(resolve)
      })
    }
    return Promise.resolve(undefined)
  })
  return resolvers
}

function requestedTimeSec(args: unknown): number {
  if (args && typeof args === 'object' && 'timeSec' in args) {
    const { timeSec } = args
    if (typeof timeSec === 'number') return timeSec
  }
  return Number.NaN
}

function frameCalls(): number[] {
  return mockInvoke.mock.calls
    .filter((call) => call[0] === 'extract_video_frame')
    .map((call) => requestedTimeSec(call[1]))
}

async function resolveFrame(resolvers: FrameResolver[], index = 0) {
  await act(async () => {
    resolvers[index]?.(new ArrayBuffer(8))
  })
}

async function setup(path = '/in/movie.mp4', duration: number | null = 100) {
  vi.mocked(open).mockResolvedValue(path)
  const resolvers = stubInvoke(duration)
  const hook = renderHookWithStore(() => useDelogo())
  await act(async () => {
    await hook.result.current.handleBrowse()
  })
  return { ...hook, resolvers }
}

async function pickOutput(result: UseDelogoResult) {
  vi.mocked(save).mockResolvedValue('/out/movie_delogo.mp4')
  await act(async () => {
    await result.handleChooseOutput()
  })
}

const RECT = { x: 10, y: 20, w: 100, h: 50 }

beforeEach(() => {
  vi.clearAllMocks()
  mockInvoke.mockReset()
  let created = 0
  createObjectURL.mockReset()
  createObjectURL.mockImplementation(() => FRAME_URLS[created++] ?? 'blob:n')
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: createObjectURL,
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: revokeObjectURL,
  })
})

describe('useDelogo', () => {
  it('browse probes the duration and captures the first frame', async () => {
    const { result, resolvers } = await setup()

    expect(mockInvoke).toHaveBeenCalledWith('probe_video_duration', {
      inputPath: '/in/movie.mp4',
    })
    expect(frameCalls()).toEqual([1])

    await resolveFrame(resolvers)

    expect(result.current.frame).toMatchObject({ url: 'blob:1', timeSec: 1 })
    expect(result.current.durationSec).toBe(100)
    expect(result.current.seekTime).toBe(1)
    expect(result.current.outputPath).toBeNull()
    expect(result.current.rects).toEqual([])
  })

  it('a video shorter than 2 seconds captures its midpoint', async () => {
    await setup('/in/short.mp4', 0.8)

    expect(frameCalls()).toEqual([0.4])
  })

  it('a null duration still captures at 1 second', async () => {
    const { result } = await setup('/in/movie.mp4', null)

    expect(frameCalls()).toEqual([1])
    expect(result.current.durationSec).toBeNull()
    expect(result.current.seekTime).toBe(1)
  })

  it('seek requests are coalesced while a frame is in flight', async () => {
    const { result, resolvers } = await setup()

    act(() => {
      result.current.handleSeek(5)
    })
    act(() => {
      result.current.handleSeek(9)
    })
    expect(frameCalls()).toEqual([1])

    await resolveFrame(resolvers)

    expect(frameCalls()).toEqual([1, 9])
    expect(result.current.seekTime).toBe(9)
  })

  it('seekTime stays 0.1s before the end of the video', async () => {
    const { result, resolvers } = await setup('/in/movie.mp4', 10)

    expect(result.current.seekMax).toBe(9.9)
    act(() => {
      result.current.handleSeek(10)
    })

    expect(result.current.seekTime).toBe(9.9)
    expect(frameCalls()).toEqual([1])

    await resolveFrame(resolvers)

    expect(frameCalls()).toEqual([1, 9.9])
  })

  it('a late frame from a previous input is ignored', async () => {
    const { result, resolvers } = await setup('/in/a.mp4')

    vi.mocked(open).mockResolvedValue('/in/b.mp4')
    await act(async () => {
      await result.current.handleBrowse()
    })
    await resolveFrame(resolvers, 0)

    expect(result.current.frame).toBeNull()
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(frameCalls()).toEqual([1, 1])

    await resolveFrame(resolvers, 1)

    expect(result.current.frame?.url).toBe('blob:1')
    expect(result.current.inputPath).toBe('/in/b.mp4')
  })

  it('frame object URLs are revoked when replaced and on reset', async () => {
    const { result, resolvers } = await setup()

    await resolveFrame(resolvers)
    act(() => {
      result.current.handleSeek(5)
    })
    await resolveFrame(resolvers, 1)
    expect(result.current.frame?.url).toBe('blob:2')

    act(() => {
      result.current.reset()
    })

    expect(revokeObjectURL).toHaveBeenCalledTimes(2)
    expect(revokeObjectURL).toHaveBeenNthCalledWith(1, 'blob:1')
    expect(revokeObjectURL).toHaveBeenNthCalledWith(2, 'blob:2')
    expect(result.current.frame).toBeNull()
    expect(result.current.inputPath).toBeNull()
  })

  it('revokes the frame URL on unmount', async () => {
    const { result, resolvers, unmount } = await setup()
    await resolveFrame(resolvers)

    unmount()

    expect(revokeObjectURL).toHaveBeenCalledWith('blob:1')
    expect(result.current.frame?.url).toBe('blob:1')
  })

  it('discards a frame that resolves after unmount', async () => {
    const { resolvers, unmount } = await setup()

    unmount()
    await resolveFrame(resolvers)

    expect(createObjectURL).not.toHaveBeenCalled()
    expect(frameCalls()).toEqual([1])
  })

  it('frame extraction failure sets frameError and toasts', async () => {
    vi.mocked(open).mockResolvedValue('/in/movie.mp4')
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === 'probe_video_duration') return Promise.resolve(100)
      if (cmd === 'extract_video_frame') {
        return Promise.reject(new Error('ERR::DELOGO_FRAME_EXTRACT_FAILED'))
      }
      return Promise.resolve(undefined)
    })
    const { result } = renderHookWithStore(() => useDelogo())

    await act(async () => {
      await result.current.handleBrowse()
    })

    await waitFor(() =>
      expect(result.current.frameError).toBe(
        'delogo.error.frame_extract_failed',
      ),
    )
    expect(toast.error).toHaveBeenCalledWith('delogo.frameFailed', {
      description: 'delogo.error.frame_extract_failed',
    })
    expect(result.current.frame).toBeNull()
  })

  it('handleFrameLoad stores the video size on the frame', async () => {
    const { result, resolvers } = await setup()
    await resolveFrame(resolvers)

    act(() => {
      result.current.handleFrameLoad({ width: 1920, height: 1080 })
    })

    expect(result.current.frame?.size).toEqual({ width: 1920, height: 1080 })
  })

  it('addRect, updateRect and undo/redo keep a single history', () => {
    const { result } = renderHookWithStore(() => useDelogo())

    expect(result.current.canUndo).toBe(false)
    act(() => {
      result.current.addRect(RECT)
    })
    expect(result.current.rects).toEqual([RECT])
    expect(result.current.selected).toBe(0)
    expect(result.current.canUndo).toBe(true)
    expect(result.current.canRedo).toBe(false)

    act(() => {
      result.current.undo()
    })
    expect(result.current.rects).toEqual([])
    expect(result.current.selected).toBe(-1)
    expect(result.current.canRedo).toBe(true)

    act(() => {
      result.current.redo()
    })
    expect(result.current.rects).toEqual([RECT])

    const moved = { ...RECT, x: 50 }
    act(() => {
      result.current.updateRect(0, moved, false)
    })
    expect(result.current.rects).toEqual([moved])

    act(() => {
      result.current.undo()
    })
    expect(result.current.rects).toEqual([])
  })

  it('selectRect changes the selection without touching history', () => {
    const { result } = renderHookWithStore(() => useDelogo())

    act(() => {
      result.current.addRect(RECT)
    })
    act(() => {
      result.current.addRect({ ...RECT, x: 300 })
    })
    expect(result.current.selected).toBe(1)
    const historyAfterAdds = [result.current.canUndo, result.current.canRedo]

    act(() => {
      result.current.selectRect(0)
    })

    expect(result.current.selected).toBe(0)
    expect([result.current.canUndo, result.current.canRedo]).toEqual(
      historyAfterAdds,
    )
  })

  it('deleting the selected box moves the selection', () => {
    const { result } = renderHookWithStore(() => useDelogo())

    act(() => {
      result.current.addRect(RECT)
    })
    act(() => {
      result.current.addRect({ ...RECT, x: 300 })
    })
    act(() => {
      result.current.deleteRect(0)
    })
    expect(result.current.rects).toEqual([{ ...RECT, x: 300 }])
    expect(result.current.selected).toBe(0)

    act(() => {
      result.current.deleteRect(0)
    })
    expect(result.current.rects).toEqual([])
    expect(result.current.selected).toBe(-1)
  })

  it('changing the input resets rects and history', async () => {
    vi.mocked(open).mockResolvedValue('/in/movie.mp4')
    stubInvoke(100)
    const { result } = renderHookWithStore(() => useDelogo())
    act(() => {
      result.current.addRect(RECT)
    })
    act(() => {
      result.current.undo()
    })
    expect(result.current.canRedo).toBe(true)

    await act(async () => {
      await result.current.handleBrowse()
    })

    expect(result.current.rects).toEqual([])
    expect(result.current.canUndo).toBe(false)
    expect(result.current.canRedo).toBe(false)
  })

  it('delogo://progress events update progress while mounted', async () => {
    const { result } = renderHookWithStore(() => useDelogo())
    await act(async () => {})

    act(() => {
      emitTauriEvent('delogo://progress', {
        progress: 42,
        currentTimeSec: 4,
        totalDurationSec: 10,
      })
    })

    expect(result.current.progress?.progress).toBe(42)
  })

  it('choose output derives a _delogo default name', async () => {
    const { result } = await setup()

    await pickOutput(result.current)

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: 'movie_delogo.mp4' }),
    )
    expect(result.current.outputPath).toBe('/out/movie_delogo.mp4')
  })

  it('handleRemove invokes remove_logo with the rects and succeeds', async () => {
    const { result, resolvers } = await setup()
    await resolveFrame(resolvers)
    act(() => {
      result.current.addRect(RECT)
    })
    await pickOutput(result.current)
    mockInvoke.mockResolvedValueOnce({
      outputPath: '/out/movie_delogo.mp4',
    })

    await act(async () => {
      await result.current.handleRemove()
    })

    expect(mockInvoke).toHaveBeenCalledWith('remove_logo', {
      options: {
        inputPath: '/in/movie.mp4',
        outputPath: '/out/movie_delogo.mp4',
        rects: [RECT],
      },
    })
    expect(result.current.status).toBe('success')
    expect(result.current.progress?.progress).toBe(100)
    expect(toast.success).toHaveBeenCalledWith(
      'delogo.success',
      expect.objectContaining({
        action: expect.objectContaining({ label: 'delogo.openFolder' }),
      }),
    )

    act(() => {
      result.current.updateRect(0, { ...RECT, x: 60 })
    })
    expect(result.current.status).toBe('idle')
  })

  it('handleRemove does nothing without boxes', async () => {
    const { result } = await setup()
    await pickOutput(result.current)

    await act(async () => {
      await result.current.handleRemove()
    })

    expect(result.current.status).toBe('idle')
    expect(
      mockInvoke.mock.calls.some((call) => call[0] === 'remove_logo'),
    ).toBe(false)
  })

  it('rect edits and history are ignored while removing', async () => {
    const { result, resolvers } = await setup()
    await resolveFrame(resolvers)
    act(() => {
      result.current.addRect(RECT)
    })
    await pickOutput(result.current)
    let finishRemove = () => {}
    mockInvoke.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRemove = () => resolve({ outputPath: '/out/movie_delogo.mp4' })
        }),
    )
    let pending: Promise<void> | undefined
    act(() => {
      pending = result.current.handleRemove()
    })
    expect(result.current.status).toBe('removing')

    act(() => {
      result.current.addRect({ ...RECT, x: 300 })
      result.current.updateRect(0, { ...RECT, x: 99 }, false)
      result.current.deleteRect(0)
      result.current.undo()
      result.current.redo()
    })
    expect(result.current.rects).toEqual([RECT])
    expect(result.current.selected).toBe(0)

    await act(async () => {
      await result.current.handleRemove()
    })
    expect(
      mockInvoke.mock.calls.filter((call) => call[0] === 'remove_logo'),
    ).toHaveLength(1)

    await act(async () => {
      finishRemove()
      await pending
    })
    expect(result.current.status).toBe('success')

    act(() => {
      result.current.addRect({ ...RECT, x: 300 })
    })
    expect(result.current.rects).toHaveLength(2)
    expect(result.current.status).toBe('idle')
  })

  it('handleRemove failure maps ERR::DELOGO codes and toasts', async () => {
    const { result, resolvers } = await setup()
    await resolveFrame(resolvers)
    act(() => {
      result.current.addRect(RECT)
    })
    await pickOutput(result.current)
    mockInvoke.mockRejectedValueOnce(new Error('ERR::DELOGO_NO_RECT'))

    await act(async () => {
      await result.current.handleRemove()
    })

    expect(result.current.status).toBe('error')
    expect(toast.error).toHaveBeenCalledWith('delogo.failed', {
      description: 'delogo.error.no_rect',
    })
  })

  it('undo, redo, and a new output after a successful run allow running again', async () => {
    const { result } = await setup()
    act(() => {
      result.current.addRect(RECT)
    })
    act(() => {
      result.current.addRect({ ...RECT, x: 300 })
    })
    act(() => {
      result.current.undo()
    })
    await pickOutput(result.current)
    const runSuccessfully = async () => {
      mockInvoke.mockResolvedValueOnce({ outputPath: '/out/movie_delogo.mp4' })
      await act(async () => {
        await result.current.handleRemove()
      })
      expect(result.current.status).toBe('success')
    }

    await runSuccessfully()
    act(() => {
      result.current.redo()
    })
    expect(result.current.status).toBe('idle')

    await runSuccessfully()
    act(() => {
      result.current.undo()
    })
    expect(result.current.status).toBe('idle')

    await runSuccessfully()
    await pickOutput(result.current)
    expect(result.current.status).toBe('idle')
  })

  it('reveal invokes reveal_in_folder with the output path', async () => {
    const { result, resolvers } = await setup()
    await resolveFrame(resolvers)
    await pickOutput(result.current)

    await act(async () => {
      await result.current.handleReveal()
    })

    expect(mockInvoke).toHaveBeenCalledWith('reveal_in_folder', {
      path: '/out/movie_delogo.mp4',
    })
  })
})
