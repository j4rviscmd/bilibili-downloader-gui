import { store } from '@/app/store'
import { useRecordLastOpenedPage } from '@/features/settings/hooks/useRecordLastOpenedPage'
import { setSettings } from '@/features/settings/settingsSlice'
import type { SettingsPatch } from '@/features/settings/type'
import { logger } from '@/shared/lib/logger'
import { toast } from '@/shared/ui/toast'
import { mockInvoke } from '@/test/test-utils'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Provider } from 'react-redux'
import { MemoryRouter, useNavigate } from 'react-router'
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

vi.mock('@/shared/lib/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

const toastError = toast.error as unknown as Mock

function wrapperAt(route: string) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
      </Provider>
    )
  }
}

function recordedPatches(): SettingsPatch[] {
  return mockInvoke.mock.calls
    .filter(([cmd]) => cmd === 'patch_settings')
    .map(([, args]) => args?.patch)
}

describe('useRecordLastOpenedPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('records only lastOpenedPage, even with a fixed startup page', () => {
    store.dispatch(setSettings({ startupPage: '/search' }))

    renderHook(() => useRecordLastOpenedPage(), {
      wrapper: wrapperAt('/downloads'),
    })

    expect(recordedPatches()).toEqual([{ lastOpenedPage: '/downloads' }])
  })

  it('records again on every page change', async () => {
    const { result } = renderHook(
      () => {
        useRecordLastOpenedPage()
        return useNavigate()
      },
      { wrapper: wrapperAt('/popular') },
    )

    act(() => result.current('/downloads'))
    act(() => result.current('/video-search?q=cat'))

    await waitFor(() => {
      expect(recordedPatches()).toEqual([
        { lastOpenedPage: '/popular' },
        { lastOpenedPage: '/downloads' },
        { lastOpenedPage: '/popular' },
      ])
    })
  })
  it('queues the next save behind an unsettled earlier one', async () => {
    let releaseFirstSave!: () => void
    const firstSave = new Promise<void>((resolve) => {
      releaseFirstSave = resolve
    })
    mockInvoke.mockImplementationOnce(() => firstSave)

    const { result } = renderHook(
      () => {
        useRecordLastOpenedPage()
        return useNavigate()
      },
      { wrapper: wrapperAt('/popular') },
    )

    act(() => result.current('/downloads'))
    act(() => result.current('/search'))

    expect(
      mockInvoke.mock.calls.filter(([cmd]) => cmd === 'patch_settings'),
    ).toHaveLength(1)

    await act(async () => releaseFirstSave())
    await waitFor(() => {
      expect(
        mockInvoke.mock.calls.filter(([cmd]) => cmd === 'patch_settings'),
      ).toHaveLength(3)
    })

    expect(recordedPatches()).toEqual([
      { lastOpenedPage: '/popular' },
      { lastOpenedPage: '/downloads' },
      { lastOpenedPage: '/search' },
    ])
  })

  it('does not record again when only the search params change', () => {
    const { result } = renderHook(
      () => {
        useRecordLastOpenedPage()
        return useNavigate()
      },
      { wrapper: wrapperAt('/video-search?q=cat') },
    )

    act(() => result.current('/video-search?q=dog'))

    expect(recordedPatches()).toEqual([{ lastOpenedPage: '/popular' }])
  })

  it('records /popular for the /video-search results view (keyword is not kept)', () => {
    renderHook(() => useRecordLastOpenedPage(), {
      wrapper: wrapperAt('/video-search?q=cat'),
    })

    expect(recordedPatches()).toEqual([{ lastOpenedPage: '/popular' }])
  })

  it('does not record /settings, so quitting from it keeps the previous page', () => {
    renderHook(() => useRecordLastOpenedPage(), {
      wrapper: wrapperAt('/settings'),
    })

    expect(recordedPatches()).toEqual([])
  })

  it('does not record transient routes', () => {
    for (const route of ['/', '/init', '/error']) {
      const { unmount } = renderHook(() => useRecordLastOpenedPage(), {
        wrapper: wrapperAt(route),
      })
      unmount()
    }

    expect(recordedPatches()).toEqual([])
  })

  it('only logs a warning when the save fails', async () => {
    mockInvoke.mockRejectedValueOnce(new Error('disk full'))
    renderHook(() => useRecordLastOpenedPage(), {
      wrapper: wrapperAt('/downloads'),
    })

    await waitFor(() => expect(logger.warn).toHaveBeenCalledTimes(1))
    expect(toastError).not.toHaveBeenCalled()
  })
})
