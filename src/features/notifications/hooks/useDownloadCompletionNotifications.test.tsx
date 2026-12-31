import { store } from '@/app/store'
import { useDownloadCompletionNotifications } from '@/features/notifications/hooks/useDownloadCompletionNotifications'
import { setSettings } from '@/features/settings/settingsSlice'
import type { Settings } from '@/features/settings/type'
import i18n from '@/i18n'
import {
  clearFinishedQueueItems,
  updateQueueStatus,
} from '@/shared/queue/queueSlice'
import { resetQueue, seedSession } from '@/test/test-utils'
import { getCurrentWindow, UserAttentionType } from '@tauri-apps/api/window'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { mockNotifyInBackground } = vi.hoisted(() => ({
  mockNotifyInBackground: vi.fn(),
}))

vi.mock('@/shared/lib/osNotification', () => ({
  notifyInBackground: mockNotifyInBackground,
}))

const mockRequestUserAttention = getCurrentWindow()
  .requestUserAttention as unknown as ReturnType<typeof vi.fn>

const baselineSettings: Settings = {
  dlOutputPath: '',
  language: 'en',
  showGithubStars: true,
  fontSize: 14,
  trimMode: 'copy',
  audioFormat: 'mp3',
  theme: 'light',
  showTaskbarProgress: true,
  flashTaskbarOnComplete: true,
  notifyOnDownloadComplete: true,
  notifyOnError: true,
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <Provider store={store}>{children}</Provider>
)

/** Seeds one running part; its downloadId is `child-1` via the parent id. */
let seededChildId = 'child-1-p1'

function seedRunning() {
  const parentId = seedSession('BVnoti', [
    { partIndex: 1, cid: 1, status: 'running' },
  ])
  seededChildId = `${parentId}-p1`
  return parentId
}

describe('useDownloadCompletionNotifications', () => {
  beforeEach(() => {
    store.dispatch(setSettings(baselineSettings))
    resetQueue()
    mockRequestUserAttention.mockClear()
  })
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('flashes Informational on active → settled with success', async () => {
    const tSpy = vi.spyOn(i18n, 't')
    seedRunning()
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    store.dispatch(
      updateQueueStatus({ downloadId: seededChildId, status: 'done' }),
    )
    await waitFor(() => {
      expect(mockRequestUserAttention).toHaveBeenCalledWith(
        UserAttentionType.Informational,
      )
      expect(mockNotifyInBackground).toHaveBeenCalledWith(
        true,
        'notifications.download_complete_title',
        'notifications.download_complete_body',
      )
      expect(tSpy).toHaveBeenCalledWith(
        'notifications.download_complete_body',
        { count: 1 },
      )
    })
  })

  it('notifies with mixed counts when some parts failed', async () => {
    const tSpy = vi.spyOn(i18n, 't')
    const parentId = seedSession('BVnoti', [
      { partIndex: 1, cid: 1, status: 'running' },
      { partIndex: 2, cid: 2, status: 'running' },
    ])
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    store.dispatch(
      updateQueueStatus({ downloadId: `${parentId}-p1`, status: 'done' }),
    )
    store.dispatch(
      updateQueueStatus({ downloadId: `${parentId}-p2`, status: 'error' }),
    )
    await waitFor(() => {
      expect(mockNotifyInBackground).toHaveBeenCalledWith(
        true,
        'notifications.download_complete_title',
        'notifications.download_complete_mixed_body',
      )
      expect(tSpy).toHaveBeenCalledWith(
        'notifications.download_complete_mixed_body',
        { done: 1, failed: 1 },
      )
    })
  })

  it('keeps mid-batch results when finished sessions are cleared', async () => {
    const tSpy = vi.spyOn(i18n, 't')
    // Session A succeeds and is fully settled; session B is still running.
    const parentA = seedSession('BVcleared', [
      { partIndex: 1, cid: 1, status: 'running' },
    ])
    const parentB = seedSession('BVrunning', [
      { partIndex: 1, cid: 2, status: 'running' },
    ])
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    // Act-flush the intermediate settle so the hook tallies session A's
    // result before the clear removes it from the queue.
    await act(async () => {
      store.dispatch(
        updateQueueStatus({ downloadId: `${parentA}-p1`, status: 'done' }),
      )
    })
    // "Clear finished" removes the settled session A while B still runs.
    await act(async () => {
      await store.dispatch(clearFinishedQueueItems())
    })
    expect(store.getState().queue.some((q) => q.downloadId === parentA)).toBe(
      false,
    )
    expect(store.getState().queue.some((q) => q.downloadId === parentB)).toBe(
      true,
    )
    store.dispatch(
      updateQueueStatus({ downloadId: `${parentB}-p1`, status: 'error' }),
    )
    await waitFor(() => {
      expect(mockNotifyInBackground).toHaveBeenCalledWith(
        true,
        'notifications.download_complete_title',
        'notifications.download_complete_mixed_body',
      )
      expect(tSpy).toHaveBeenCalledWith(
        'notifications.download_complete_mixed_body',
        { done: 1, failed: 1 },
      )
    })
  })

  it('does not notify completion when all parts failed', async () => {
    seedRunning()
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    store.dispatch(
      updateQueueStatus({ downloadId: seededChildId, status: 'error' }),
    )
    await waitFor(() => {
      expect(mockRequestUserAttention).toHaveBeenCalledWith(
        UserAttentionType.Critical,
      )
    })
    expect(mockNotifyInBackground).not.toHaveBeenCalled()
  })

  it('passes enabled=false when notifyOnDownloadComplete is disabled', async () => {
    store.dispatch(
      setSettings({
        ...baselineSettings,
        notifyOnDownloadComplete: false,
      }),
    )
    seedRunning()
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    store.dispatch(
      updateQueueStatus({ downloadId: seededChildId, status: 'done' }),
    )
    await waitFor(() => {
      expect(mockNotifyInBackground).toHaveBeenCalledWith(
        false,
        'notifications.download_complete_title',
        'notifications.download_complete_body',
      )
    })
  })

  it('flashes Critical when a part errored', async () => {
    seedRunning()
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    store.dispatch(
      updateQueueStatus({ downloadId: seededChildId, status: 'error' }),
    )
    await waitFor(() => {
      expect(mockRequestUserAttention).toHaveBeenCalledWith(
        UserAttentionType.Critical,
      )
    })
  })

  it('does NOT flash when all parts are cancelled', async () => {
    seedRunning()
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    store.dispatch(
      updateQueueStatus({ downloadId: seededChildId, status: 'cancelled' }),
    )
    await waitFor(() => {
      expect(store.getState().queue[0]?.status).toBe('cancelled')
    })
    expect(mockRequestUserAttention).not.toHaveBeenCalled()
  })

  it('does not count retained finished successes when the new batch fails', async () => {
    seedSession('BVold', [{ partIndex: 1, cid: 1, status: 'done' }])
    seedRunning()
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    await act(async () => {
      store.dispatch(
        updateQueueStatus({ downloadId: seededChildId, status: 'error' }),
      )
    })
    expect(mockRequestUserAttention).toHaveBeenCalledWith(
      UserAttentionType.Critical,
    )
    expect(mockNotifyInBackground).not.toHaveBeenCalled()
  })

  it('ignores retained finished sessions when all cancelled', async () => {
    seedSession('BVold', [{ partIndex: 1, cid: 1, status: 'done' }])
    const parentId = seedRunning()
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    await act(async () => {
      store.dispatch(
        updateQueueStatus({ downloadId: seededChildId, status: 'cancelled' }),
      )
    })
    expect(
      store.getState().queue.find((q) => q.downloadId === parentId)?.status,
    ).toBe('cancelled')
    expect(mockRequestUserAttention).not.toHaveBeenCalled()
    expect(mockNotifyInBackground).not.toHaveBeenCalled()
  })

  it('swallows requestUserAttention rejections', async () => {
    mockRequestUserAttention.mockRejectedValueOnce(new Error('os refused'))
    seedRunning()
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    store.dispatch(
      updateQueueStatus({ downloadId: seededChildId, status: 'done' }),
    )

    // The promise rejection is caught and logged, never unhandled
    await waitFor(() => {
      expect(store.getState().queue[0]?.status).toBe('done')
    })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(mockRequestUserAttention).toHaveBeenCalledTimes(1)
  })

  it('does NOT flash when flashTaskbarOnComplete is disabled', async () => {
    store.dispatch(
      setSettings({ ...baselineSettings, flashTaskbarOnComplete: false }),
    )
    seedRunning()
    renderHook(() => useDownloadCompletionNotifications(), { wrapper })
    store.dispatch(
      updateQueueStatus({ downloadId: seededChildId, status: 'done' }),
    )
    await waitFor(() => {
      expect(store.getState().queue[0]?.status).toBe('done')
      expect(mockNotifyInBackground).toHaveBeenCalledWith(
        true,
        'notifications.download_complete_title',
        'notifications.download_complete_body',
      )
    })
    expect(mockRequestUserAttention).not.toHaveBeenCalled()
  })
})
