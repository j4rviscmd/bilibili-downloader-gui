import App from '@/App'
import { store } from '@/app/store'
import { setFirefoxAccessDenied } from '@/features/init/model/initSlice'
import { setSettings } from '@/features/settings/settingsSlice'
import { toast } from '@/shared/ui/toast'
import { mockInvoke, renderWithProviders } from '@/test/test-utils'
import { act, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Routing smoke: every page is replaced by a marker so the routing tests
// assert ONLY the route table — which page component each path mounts.
// Page internals are covered by their own suites. The window-reveal
// describe below covers App's useRevealMainWindow wiring.
vi.mock('@/pages', () => ({
  default: () => <div>page:index</div>,
}))
vi.mock('@/pages/init', () => ({
  default: () => <div>page:init</div>,
}))
vi.mock('@/pages/error', () => ({
  default: () => <div>page:error</div>,
}))
vi.mock('@/pages/search', () => ({
  SearchContent: () => <div>page:search</div>,
}))
vi.mock('@/pages/downloads', () => ({
  DownloadsContent: () => <div>page:downloads</div>,
}))
vi.mock('@/pages/history', () => ({
  HistoryContent: () => <div>page:history</div>,
}))
vi.mock('@/pages/favorite', () => ({
  FavoriteContent: () => <div>page:favorite</div>,
}))
vi.mock('@/pages/watch-history', () => ({
  WatchHistoryContent: () => <div>page:watch-history</div>,
}))
vi.mock('@/pages/trim', () => ({
  TrimContent: () => <div>page:trim</div>,
}))
vi.mock('@/pages/concat', () => ({
  ConcatContent: () => <div>page:concat</div>,
}))
vi.mock('@/pages/audio', () => ({
  AudioContent: () => <div>page:audio</div>,
}))
vi.mock('@/pages/resolution', () => ({
  ResolutionContent: () => <div>page:resolution</div>,
}))
vi.mock('@/pages/rotation', () => ({
  RotationContent: () => <div>page:rotation</div>,
}))

/** The persistent page mounts every visited page but hides inactive ones. */
function expectVisible(marker: string) {
  const el = screen.getByText(marker)
  // PersistentPageLayout hides inactive pages via display:none.
  expect(el.parentElement!.style.display).toBe('')
  expect(el).toBeVisible()
}

// Shared by both describes: the real layout shell's GitHubStars chains
// .then on invoke() and formats the star count; the bare vi.fn() from
// setup returns undefined, so give the relevant commands concrete payloads.
beforeEach(() => {
  mockInvoke.mockImplementation((cmd: string) =>
    cmd === 'get_repo_stars'
      ? Promise.resolve(1234)
      : Promise.resolve(undefined),
  )
  store.dispatch(setFirefoxAccessDenied(false))
})

describe('App routing', () => {
  it.each([
    ['/', 'page:index'],
    ['/init', 'page:init'],
    ['/error', 'page:error'],
    ['/search', 'page:search'],
    ['/downloads', 'page:downloads'],
    ['/history', 'page:history'],
    ['/favorite', 'page:favorite'],
    ['/watch-history', 'page:watch-history'],
    ['/trim', 'page:trim'],
    ['/concat', 'page:concat'],
    ['/audio', 'page:audio'],
    ['/resolution', 'page:resolution'],
    ['/rotation', 'page:rotation'],
  ])('mounts the right page for %s', (route, marker) => {
    renderWithProviders(<App />, { route })
    expectVisible(marker)
  })

  it('redirects unknown persistent paths to /search', () => {
    renderWithProviders(<App />, { route: '/does-not-exist' })

    expect(screen.getByText('page:search')).toBeInTheDocument()
    expect(screen.queryByText('page:index')).not.toBeInTheDocument()
  })
})

describe('App last opened page', () => {
  it('records the open page as the last opened page', () => {
    renderWithProviders(<App />, { route: '/downloads' })

    expect(mockInvoke).toHaveBeenCalledWith('patch_settings', {
      patch: { lastOpenedPage: '/downloads' },
    })
  })
})

describe('App window reveal', () => {
  it('invokes show_main on mount to reveal the hidden main window', () => {
    renderWithProviders(<App />)

    // The Rust side builds the main window with visible(false) (anti-flash);
    // App's useRevealMainWindow is the only reveal path — without this
    // invoke the app never becomes visible.
    expect(mockInvoke).toHaveBeenCalledWith('show_main')
  })
})

describe('App Firefox permission dialog', () => {
  it('mounts the dialog behind the init flag', async () => {
    store.dispatch(setFirefoxAccessDenied(true))
    renderWithProviders(<App />)

    expect(
      await screen.findByText('login.firefoxPermissionTitle'),
    ).toBeInTheDocument()
  })
})

describe('App toast position', () => {
  it('shows toasts at the position stored in settings', async () => {
    renderWithProviders(<App />)

    act(() => store.dispatch(setSettings({ toastPosition: 'top-left' })))
    toast.info('Moved toast')

    const el = await screen.findByText('Moved toast')
    expect(el.closest('.Toastify__toast-container--top-left')).not.toBeNull()
    expect(
      document.querySelector('.Toastify__toast-container--bottom-right'),
    ).toBeNull()
  })
})
