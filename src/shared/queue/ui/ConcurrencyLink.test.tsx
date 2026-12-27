import { store } from '@/app/store'
import { setSettings } from '@/features/settings/settingsSlice'
import { mockInvoke, renderWithProviders } from '@/test/test-utils'
import { screen } from '@testing-library/react'
import { useLocation, useNavigationType } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ConcurrencyLink } from './ConcurrencyLink'

/** Renders the in-router location so tests can assert navigation targets. */
function LocationProbe() {
  const { pathname, search } = useLocation()
  return (
    <span data-testid="location-probe">
      {pathname}
      {search}
    </span>
  )
}

function NavigationTypeProbe() {
  return <span data-testid="navigation-type">{useNavigationType()}</span>
}

describe('ConcurrencyLink', () => {
  beforeEach(() => {
    mockInvoke.mockResolvedValue(undefined)
    store.dispatch(setSettings({ maxConcurrentDownloads: 2 }))
  })

  afterEach(() => {
    // Why: the mismatch tests below rewrite the real jsdom URL
    // (window.history.replaceState) and the link reads window.location at
    // click time — restore '/' after each test so a stale /settings or
    // /downloads never leaks into the rest of this file.
    window.history.replaceState({}, '', '/')
  })

  it('renders the live cap and deep-links to the concurrency setting', async () => {
    store.dispatch(setSettings({ maxConcurrentDownloads: 3 }))
    // Note: browser URL deliberately mismatches the MemoryRouter route
    // (/settings) below — the PUSH expectation proves the replace/push
    // decision reads window.location, not the router location.
    window.history.replaceState({}, '', '/downloads')
    const { user } = renderWithProviders(
      <>
        <ConcurrencyLink />
        <LocationProbe />
        <NavigationTypeProbe />
      </>,
      { route: '/settings' },
    )

    const link = screen.getByTestId('concurrency-link')
    expect(screen.getByTestId('concurrency-badge')).toHaveTextContent('3')
    // aria-label carries the cap for screen readers (the badge digit is
    // visual only).
    expect(link).toHaveAttribute(
      'aria-label',
      'downloadStatus.concurrent_downloads_tooltip ×3',
    )
    await user.click(link)

    expect(await screen.findByTestId('location-probe')).toHaveTextContent(
      '/settings?category=download&anchor=max-concurrent-downloads',
    )
    expect(screen.getByTestId('navigation-type')).toHaveTextContent('PUSH')
  })

  it('replaces when the browser URL is already /settings, even before the router location catches up', async () => {
    // Why: simulates the lag window — HistoryRouter applies location
    // updates inside React.startTransition, so right after arriving on
    // /settings the router can still show the previous page (MemoryRouter
    // route /downloads below) while window.location already says
    // /settings; the click must replace, not push a duplicate.
    window.history.replaceState({}, '', '/settings')
    const { user } = renderWithProviders(
      <>
        <ConcurrencyLink />
        <NavigationTypeProbe />
      </>,
      { route: '/downloads' },
    )

    await user.click(screen.getByTestId('concurrency-link'))

    expect(screen.getByTestId('navigation-type')).toHaveTextContent('REPLACE')
  })

  it('clamps a hand-edited out-of-range value for display', () => {
    store.dispatch(setSettings({ maxConcurrentDownloads: 7 }))
    renderWithProviders(
      <>
        <ConcurrencyLink />
        <LocationProbe />
      </>,
    )

    // Mirror of the runner's 1..4 clamp — the badge must agree with the
    // effective slot count even on a hand-edited settings.json.
    expect(screen.getByTestId('concurrency-badge')).toHaveTextContent('4')
  })
})
