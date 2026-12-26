import { store } from '@/app/store'
import {
  setFirefoxAccessDenied,
  setFirefoxPermissionDismissed,
} from '@/features/init/model/initSlice'
import { setLoginMethod as setLoginMethodAction } from '@/features/login/model/loginSlice'
import { setSettings } from '@/features/settings/settingsSlice'
import type { Settings } from '@/features/settings/type'
import type { User } from '@/features/user/types'
import { renderWithProviders } from '@/test/test-utils'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import AppBar from './AppBar'

// Child feature widgets have their own concerns (settings hook, QR polling,
// star fetching); stub them so this suite stays on AppBar's own logic.
vi.mock('@/features/login', () => ({
  QRCodeLoginDialog: ({ open }: { open: boolean }) =>
    open ? <div>qr-login-dialog</div> : null,
}))
vi.mock('@/features/preference/ui/LanguageSwitcher', () => ({
  default: () => <div>language-switcher</div>,
}))
vi.mock('@/features/preference/ui/AppBarThemePresetButton', () => ({
  default: () => <div>appbar-theme-preset</div>,
}))
vi.mock('@/features/preference/ui/ToggleThemeButton', () => ({
  default: (props: { theme: string }) => <div>theme-{props.theme}</div>,
}))
vi.mock('@/shared/ui/GitHubStars', () => ({
  GitHubStars: () => <div>github-stars</div>,
}))

/** Builds a User with the login fields the AppBar branches on. */
function createUser(
  overrides: { uname?: string; isLogin?: boolean; hasCookie?: boolean } = {},
): User {
  return {
    code: 0,
    message: '',
    ttl: 0,
    data: {
      uname: overrides.uname ?? '',
      isLogin: overrides.isLogin ?? false,
      wbiImg: { imgUrl: '', subUrl: '' },
    },
    hasCookie: overrides.hasCookie ?? false,
  }
}

const baseSettings: Settings = {
  dlOutputPath: '',
  language: 'en',
  showGithubStars: true,
  trimMode: 'copy',
  audioFormat: 'mp3',
  theme: 'light',
  showTaskbarProgress: true,
  flashTaskbarOnComplete: true,
  videoCodecPriority: 'av1First',
  downloadParallelism: 8,
}

/** Renders the AppBar, seeding settings.showGithubStars before render. */
function setup(showGithubStars: boolean, user: User = createUser()) {
  store.dispatch(setSettings({ ...baseSettings, showGithubStars }))
  return renderWithProviders(
    <AppBar user={user} theme="light" setTheme={vi.fn()} />,
  )
}

describe('AppBar', () => {
  beforeEach(() => {
    store.dispatch(setFirefoxAccessDenied(false))
    store.dispatch(setFirefoxPermissionDismissed(false))
    store.dispatch(setLoginMethodAction('firefox'))
  })

  it('shows the masked username when logged in', () => {
    setup(
      true,
      createUser({ uname: 'someuser', isLogin: true, hasCookie: true }),
    )

    // Last 3 characters are masked for privacy ("someuser" -> "someu***")
    expect(screen.getByText('someu***')).toBeInTheDocument()
    expect(screen.queryByText('user.not_logged_in')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'login.loginButton' }),
    ).not.toBeInTheDocument()
  })

  it('copies the full username from the tooltip copy button', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const { user: actor } = setup(
      true,
      createUser({ uname: 'someuser', isLogin: true, hasCookie: true }),
    )
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    await actor.hover(screen.getByText('someu***'))
    const copyButton = await screen.findByRole(
      'button',
      { name: 'common.copy' },
      { timeout: 3000 },
    )
    await actor.click(copyButton)

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('someuser'))
    expect(copyButton).toHaveAttribute('data-copied', 'true')
  })

  it('copies the full username via keyboard activation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setup(
      true,
      createUser({ uname: 'someuser', isLogin: true, hasCookie: true }),
    )
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    const trigger = screen.getByTestId('appbar-user-name')
    fireEvent.keyDown(trigger, { key: 'Enter' })
    fireEvent.keyDown(trigger, { key: ' ' })

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('someuser'))
    expect(writeText).toHaveBeenCalledTimes(2)
  })

  it('restarts the copied confirmation timer on each copy', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const scheduleSpy = vi.spyOn(window, 'setTimeout')
    const clearSpy = vi.spyOn(window, 'clearTimeout')
    const { unmount } = setup(
      true,
      createUser({ uname: 'someuser', isLogin: true, hasCookie: true }),
    )
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    const trigger = screen.getByTestId('appbar-user-name')
    fireEvent.keyDown(trigger, { key: 'Enter' })
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    fireEvent.keyDown(trigger, { key: 'Enter' })
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2))

    const timers = scheduleSpy.mock.calls
      .map((call, i) =>
        call[1] === 2000 ? scheduleSpy.mock.results[i]!.value : -1,
      )
      .filter((id) => id >= 0)
    expect(timers.length).toBe(2)
    expect(clearSpy.mock.calls.map((c) => c[0])).toContain(timers[0])
    unmount()
    expect(clearSpy.mock.calls.map((c) => c[0])).toContain(timers[1])
  })

  it('masks short usernames entirely', () => {
    setup(true, createUser({ uname: 'abc', isLogin: true, hasCookie: true }))

    expect(screen.getByText('***')).toBeInTheDocument()
  })

  it('shows the login prompt and QR button when logged out', async () => {
    const { user: actor } = setup(true, createUser({ isLogin: false }))

    expect(screen.getByText('user.not_logged_in')).toBeInTheDocument()

    await actor.click(screen.getByRole('button', { name: 'login.loginButton' }))
    expect(screen.getByText('qr-login-dialog')).toBeInTheDocument()
  })

  it('treats isLogin without a cookie as logged out', () => {
    setup(true, createUser({ uname: 'ghost', isLogin: true, hasCookie: false }))

    expect(screen.getByText('user.not_logged_in')).toBeInTheDocument()
  })

  it('hides GitHub stars when the setting is off', () => {
    setup(false)

    expect(screen.queryByText('github-stars')).not.toBeInTheDocument()
  })

  it('shows GitHub stars when the setting is on', () => {
    setup(true)

    expect(screen.getByText('github-stars')).toBeInTheDocument()
  })

  it('offers a prominent permission entry while macOS denies Firefox access', async () => {
    store.dispatch(setFirefoxAccessDenied(true))
    store.dispatch(setFirefoxPermissionDismissed(true))
    const { user: actor } = setup(true, createUser({ isLogin: false }))

    await actor.click(
      screen.getByRole('button', { name: 'login.firefoxPermissionAppBar' }),
    )

    expect(store.getState().init.firefoxPermissionDismissed).toBe(false)
    expect(store.getState().init.firefoxAccessDenied).toBe(true)
  })

  it('hides the permission entry when access is not denied', () => {
    setup(true, createUser({ isLogin: false }))

    expect(
      screen.queryByRole('button', { name: 'login.firefoxPermissionAppBar' }),
    ).toBeNull()
  })

  it('hides the permission entry for other login methods', () => {
    store.dispatch(setFirefoxAccessDenied(true))
    store.dispatch(setLoginMethodAction('qrCode'))
    setup(true, createUser({ isLogin: false }))

    expect(
      screen.queryByRole('button', { name: 'login.firefoxPermissionAppBar' }),
    ).toBeNull()
  })
})
