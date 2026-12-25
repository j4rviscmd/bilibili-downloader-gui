/**
 * useSplashLifecycle suite (fake timers): language gate, fade path,
 * finish_splash on done.
 */

import { mockInvoke, renderHookWithStore } from '@/test/test-utils'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FADE_DURATION_MS, FADE_END_EVENT_GRACE_MS } from '../lib/constants'
import { useSplashLifecycle } from './useSplashLifecycle'

// setup.ts returns a single shared window instance, so this is the same
// vi.fn the splash would invoke if it still locked its own theme.
const mockSetTheme = getCurrentWindow().setTheme as unknown as ReturnType<
  typeof vi.fn
>

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  mockInvoke.mockImplementation(() => Promise.resolve(undefined))
})

afterEach(() => {
  vi.useRealTimers()
})

async function flush(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

function finishSplashCalls() {
  return mockInvoke.mock.calls.filter((c) => c[0] === 'finish_splash')
}

describe('useSplashLifecycle', () => {
  it('waits for first-run language selection before initializing', async () => {
    let enabled = false
    const { result, rerender } = renderHookWithStore(() =>
      useSplashLifecycle(enabled),
    )
    await flush(2_100)
    expect(mockInvoke).not.toHaveBeenCalledWith('initialize')
    expect(result.current.phase).toBe('active')
    enabled = true
    rerender()
    await flush(50)
    expect(mockInvoke).toHaveBeenCalledWith('initialize')
    expect(result.current.phase).toBe('fading')
  })

  it('transitions active → fading as soon as initialize resolves', async () => {
    const { result } = renderHookWithStore(() => useSplashLifecycle())
    expect(result.current.phase).toBe('active')

    // No minimum display floor: the splash shows exactly as long as the real
    // work takes, and no settings round-trip gates the lifecycle.
    await flush(50)
    expect(mockInvoke).not.toHaveBeenCalledWith('get_settings')
    expect(mockInvoke).toHaveBeenCalledWith('initialize')
    expect(result.current.phase).toBe('fading')
  })

  it('fades as soon as a slow init completes, with no added display floor', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'initialize'
        ? new Promise((resolve) => setTimeout(resolve, 3_000))
        : Promise.resolve(undefined),
    )
    const { result } = renderHookWithStore(() => useSplashLifecycle())

    // While init (3s) still runs the splash stays; fading starts at init
    // completion, not init + some floor.
    await flush(2_100)
    expect(result.current.phase).toBe('active')
    await flush(1_050)
    expect(result.current.phase).toBe('fading')
  })

  it('done phase invokes finish_splash exactly once', async () => {
    const { result } = renderHookWithStore(() => useSplashLifecycle())
    await flush(50)
    act(() => {
      result.current.onFadeComplete()
    })

    expect(mockInvoke).toHaveBeenCalledWith('finish_splash')
    const calls = mockInvoke.mock.calls.filter((c) => c[0] === 'finish_splash')
    expect(calls).toHaveLength(1)

    // Staying done must not re-fire
    await flush(50)
    expect(
      mockInvoke.mock.calls.filter((c) => c[0] === 'finish_splash'),
    ).toHaveLength(1)
    expect(result.current.phase).toBe('done')
  })

  it('onFadeComplete transitions fading → done', async () => {
    const { result } = renderHookWithStore(() => useSplashLifecycle())
    await flush(50)
    expect(result.current.phase).toBe('fading')

    act(() => {
      result.current.onFadeComplete()
    })
    expect(result.current.phase).toBe('done')
  })

  it('completes the fade on its own when the transition end never fires', async () => {
    const { result } = renderHookWithStore(() => useSplashLifecycle())
    await flush(50)
    expect(result.current.phase).toBe('fading')

    await flush(FADE_DURATION_MS + FADE_END_EVENT_GRACE_MS - 150)
    expect(result.current.phase).toBe('fading')
    expect(finishSplashCalls()).toHaveLength(0)

    await flush(300)
    expect(result.current.phase).toBe('done')
    expect(finishSplashCalls()).toHaveLength(1)

    await flush(5_000)
    expect(finishSplashCalls()).toHaveLength(1)
  })

  it('a transition end that arrives first leaves nothing for the fallback to do', async () => {
    const { result } = renderHookWithStore(() => useSplashLifecycle())
    await flush(50)
    act(() => {
      result.current.onFadeComplete()
    })

    await flush(FADE_DURATION_MS + FADE_END_EVENT_GRACE_MS + 100)
    expect(result.current.phase).toBe('done')
    expect(finishSplashCalls()).toHaveLength(1)
  })

  it('does not lock the native window theme (the Rust side sets it)', async () => {
    renderHookWithStore(() => useSplashLifecycle())
    await flush(2_100)

    // The splash must follow the theme chosen at window creation
    // (create_splash_window), not override it back to light.
    expect(mockSetTheme).not.toHaveBeenCalled()
  })
})
