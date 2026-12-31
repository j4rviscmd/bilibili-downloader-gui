import { getCurrentWindow } from '@tauri-apps/api/window'
import { onAction } from '@tauri-apps/plugin-notification'
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { logger } from '@/shared/lib/logger'
import { mockInvoke } from '@/test/test-utils'

import { useNotificationClickToFocus } from './useNotificationClickToFocus'

vi.mock('@/shared/lib/logger', () => ({
  logger: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
    trace: vi.fn(),
  },
}))

const mockOnAction = vi.mocked(onAction)
const mockUnminimize = getCurrentWindow().unminimize as unknown as ReturnType<
  typeof vi.fn
>
const unregister = vi.fn().mockResolvedValue(undefined)
let handler: ((event: { actionId: string }) => void) | undefined

describe('useNotificationClickToFocus', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    handler = undefined
    mockInvoke.mockResolvedValue(undefined)
    mockOnAction.mockImplementation(async (cb) => {
      handler = cb as (event: { actionId: string }) => void
      return {
        id: 1,
        plugin: 'notification',
        event: 'actionPerformed',
        channelId: 1,
        unregister,
      }
    })
  })

  it('registers a notification action listener on mount', () => {
    renderHook(() => useNotificationClickToFocus())
    expect(mockOnAction).toHaveBeenCalledTimes(1)
    expect(handler).toBeDefined()
  })

  it('invokes show_main when the notification is tapped', async () => {
    renderHook(() => useNotificationClickToFocus())
    handler?.({ actionId: 'tap' })
    await vi.waitFor(() => expect(mockInvoke).toHaveBeenCalledWith('show_main'))
  })

  it('restores a minimized window before focusing on tap', async () => {
    renderHook(() => useNotificationClickToFocus())
    handler?.({ actionId: 'tap' })
    await vi.waitFor(() => {
      expect(mockUnminimize).toHaveBeenCalledTimes(1)
      expect(mockUnminimize.mock.invocationCallOrder[0]).toBeLessThan(
        mockInvoke.mock.invocationCallOrder.at(-1)!,
      )
    })
  })

  it('ignores actions other than tap', () => {
    renderHook(() => useNotificationClickToFocus())
    handler?.({ actionId: 'snooze' })
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('unregisters the listener on unmount', async () => {
    const { unmount } = renderHook(() => useNotificationClickToFocus())
    unmount()
    await vi.waitFor(() => expect(unregister).toHaveBeenCalledTimes(1))
  })

  it('logs show_main failures without rejecting', async () => {
    mockInvoke.mockRejectedValueOnce(new Error('window gone'))
    renderHook(() => useNotificationClickToFocus())
    handler?.({ actionId: 'tap' })
    await vi.waitFor(() =>
      expect(logger.error).toHaveBeenCalledWith(
        'show_main failed',
        expect.anything(),
      ),
    )
  })
})
