/**
 * NotificationsSection suite: both taskbar switches and the toast position
 * persist their patch; the test button shows the sample toast.
 */

import { store } from '@/app/store'
import { setSettings } from '@/features/settings/settingsSlice'
import type { Settings } from '@/features/settings/type'
import { toast } from '@/shared/ui/toast'
import { mockInvoke, renderWithProviders } from '@/test/test-utils'
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

import { NotificationsSection } from './NotificationsSection'

const toastInfo = toast.info as unknown as Mock

const baseline: Settings = {
  dlOutputPath: '/downloads/out',
  language: 'ja',
  fontSize: 14,
  trimMode: 'copy',
  audioFormat: 'mp3',
  theme: 'light',
}

/** Returns the latest patch_settings payload (changed fields), or undefined. */
function lastSetSettings(): Partial<Settings> | undefined {
  const calls = mockInvoke.mock.calls.filter(
    (c: unknown[]) => c[0] === 'patch_settings',
  )
  const call = calls[calls.length - 1]
  return call?.[1]?.patch as Partial<Settings> | undefined
}

describe('NotificationsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockInvoke.mockResolvedValue(undefined)
    store.dispatch(setSettings(baseline))
  })

  it.each([
    ['settings.taskbar_progress_label', { showTaskbarProgress: false }],
    [
      'settings.flash_taskbar_on_complete_label',
      { flashTaskbarOnComplete: false },
    ],
    ['settings.os_notify_complete_label', { notifyOnDownloadComplete: false }],
    ['settings.os_notify_error_label', { notifyOnError: false }],
  ])('toggling %s persists it', async (labelKey, expected) => {
    const { user } = renderWithProviders(<NotificationsSection />)

    const section = screen
      .getByText(labelKey)
      .closest('div.flex.items-center.justify-between')!
    await user.click(
      section.querySelector('button[role="switch"]') as HTMLElement,
    )

    await waitFor(() => expect(lastSetSettings()).toMatchObject(expected))
  })

  it('associates the OS notification switch labels with their switches', () => {
    renderWithProviders(<NotificationsSection />)

    for (const id of ['os-notify-complete-switch', 'os-notify-error-switch']) {
      expect(document.querySelector(`label[for="${id}"]`)).not.toBeNull()
      expect(
        document.querySelector(`button[role="switch"]#${id}`),
      ).not.toBeNull()
    }
  })

  it('choosing a toast position persists it', async () => {
    const { user } = renderWithProviders(<NotificationsSection />)

    await user.click(
      screen.getByRole('combobox', { name: 'settings.toast_position_label' }),
    )
    await user.click(
      screen.getByRole('option', { name: 'settings.toast_position_top_left' }),
    )

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ toastPosition: 'top-left' }),
    )
  })

  it('shows bottom-right when the stored toast position is unknown', () => {
    store.dispatch(
      setSettings({
        ...baseline,
        toastPosition: 'middle',
      } as unknown as Settings),
    )

    renderWithProviders(<NotificationsSection />)

    expect(
      screen.getByRole('combobox', { name: 'settings.toast_position_label' }),
    ).toHaveTextContent('settings.toast_position_bottom_right')
  })

  it('the test button shows the sample toast', async () => {
    const { user } = renderWithProviders(<NotificationsSection />)

    await user.click(
      screen.getByRole('button', { name: 'settings.toast_test_button' }),
    )

    expect(toastInfo).toHaveBeenCalledWith('settings.toast_test_message')
  })
})
