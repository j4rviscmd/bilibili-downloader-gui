/**
 * PageLayoutShell suite.
 *
 * Heavy siblings are stubbed; the sidebar/app-bar chrome, the route-aware
 * settings nav button and the children slot are asserted against the real
 * store.
 */

import { dropSameUrlPush } from '@/app/lib/dropSameUrlPush'
import { store } from '@/app/store'
import { renderWithProviders } from '@/test/test-utils'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import {
  unstable_HistoryRouter as HistoryRouter,
  Route,
  Routes,
  UNSAFE_createMemoryHistory,
} from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// AppBar chrome: GitHubStars fetches star counts (own suite in shared/ui)
vi.mock('@/shared/ui/GitHubStars', () => ({
  GitHubStars: () => <div data-testid="github-stars" />,
}))

import { PageLayoutShell } from './PageLayout'

function renderShell(route = '/search') {
  return renderWithProviders(
    <Routes>
      <Route path="/*" element={<PageLayoutShell>page-body</PageLayoutShell>} />
    </Routes>,
    { route },
  )
}

/**
 * The footer nav button, located via its visible span (tooltip also
 * contributes to the accessible name, so role+name is brittle).
 */
function navButton(labelKey: string): HTMLElement {
  return screen
    .getAllByText(labelKey)
    .map((el) => el.closest('button'))
    .find((btn): btn is HTMLButtonElement => btn !== null)!
}

describe('PageLayoutShell', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the chrome and children', () => {
    renderShell()

    expect(screen.getByText('page-body')).toBeInTheDocument()
    // Chrome pieces: sidebar toggle at the top of the sidebar (its label
    // depends on the collapsed state), settings nav, app bar
    expect(
      screen.getByRole('button', { name: /nav\.aria\.(open|close)Sidebar/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'settings.title' }),
    ).toBeInTheDocument()
  })

  it('toggles the sidebar collapsed state from the sidebar top button', async () => {
    const { user } = renderShell('/search')

    // Sidebar starts expanded, so the button offers collapsing
    await user.click(
      screen.getByRole('button', { name: 'nav.aria.closeSidebar' }),
    )

    await vi.waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'nav.aria.openSidebar' }),
      ).toBeInTheDocument(),
    )
  })

  it('does not stack /settings entries when the settings nav is re-clicked on /settings', async () => {
    // Why: renderWithProviders' MemoryRouter is internal to the helper and
    // this test must observe history.location identity across re-clicks, so
    // it mounts its own dropSameUrlPush-wrapped history instead.
    const history = dropSameUrlPush(
      UNSAFE_createMemoryHistory({
        initialEntries: ['/settings'],
        v5Compat: true,
      }),
    )
    render(
      <Provider store={store}>
        <HistoryRouter history={history}>
          <PageLayoutShell>page-body</PageLayoutShell>
        </HistoryRouter>
      </Provider>,
    )
    const user = userEvent.setup()
    const initial = history.location

    await user.click(screen.getByTestId('nav-settings'))
    await user.click(screen.getByTestId('nav-settings'))

    expect(history.location).toBe(initial)

    await user.click(
      screen.getByRole('button', { name: 'nav.aria.videoSearch' }),
    )

    expect(history.location.pathname).toBe('/popular')
  })

  it('marks the settings nav active only on /settings', () => {
    renderShell('/settings')

    expect(navButton('settings.title').getAttribute('data-active')).toBe('true')
  })

  it('clicking the settings footer button navigates to /settings', async () => {
    const { user } = renderShell('/search')

    await user.click(navButton('settings.title'))

    await vi.waitFor(() =>
      expect(navButton('settings.title').getAttribute('data-active')).toBe(
        'true',
      ),
    )
  })
})
