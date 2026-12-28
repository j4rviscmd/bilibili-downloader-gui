/**
 * GeneralSection suite (three-layer strategy — key wiring only).
 *
 * - useSettings stays real: assertions go through the seeded singleton
 *   store and the 'patch_settings' mockInvoke payload.
 * - Language changes go through updateLanguage (i18n reload + a single
 *   {language} patch — the former form double-persist is gone).
 */

import { store } from '@/app/store'
import { setSettings } from '@/features/settings/settingsSlice'
import type { Settings } from '@/features/settings/type'
import { PAGE_DEFS, TOGGLEABLE_PAGES, pageKey } from '@/shared/layout/pages'
import { toast } from '@/shared/ui/toast'
import { mockInvoke, renderWithProviders } from '@/test/test-utils'
import { platform, type Platform } from '@tauri-apps/plugin-os'
import { act, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

import { GeneralSection } from './GeneralSection'

const toastSuccess = toast.success as unknown as Mock
const toastError = toast.error as unknown as Mock
const FONT_COMBO = { name: 'settings.font_label' } as const

const baseline: Settings = {
  dlOutputPath: '/downloads/out',
  language: 'ja',
  fontSize: 14,
  trimMode: 'copy',
  audioFormat: 'mp3',
  theme: 'light',
  disabledPages: [],
}

/** Returns the latest patch_settings payload (changed fields), or undefined. */
function lastSetSettings(): Partial<Settings> | undefined {
  const calls = mockInvoke.mock.calls.filter(
    (c: unknown[]) => c[0] === 'patch_settings',
  )
  const call = calls[calls.length - 1]
  return call?.[1]?.patch as Partial<Settings> | undefined
}

function seedSettings(partial: Partial<Settings> = {}) {
  vi.clearAllMocks()
  mockInvoke.mockResolvedValue(undefined)
  store.dispatch(setSettings({ ...baseline, ...partial }))
}

async function fireFontEvent(type: 'load' | 'error'): Promise<void> {
  await act(() =>
    document.getElementById('app-font')!.dispatchEvent(new Event(type)),
  )
}

describe('GeneralSection', () => {
  beforeEach(() => {
    document.getElementById('app-font')?.remove()
    document.getElementById('font-previews')?.remove()
    document.documentElement.style.removeProperty('--app-font-pick')
  })
  it('shows the default while fontFamily is unset or unknown', () => {
    seedSettings()
    const { unmount } = renderWithProviders(<GeneralSection />)
    expect(screen.getByRole('combobox', FONT_COMBO)).toHaveTextContent(
      'settings.font_default',
    )
    unmount()

    seedSettings({ fontFamily: 'nope' as unknown as Settings['fontFamily'] })
    renderWithProviders(<GeneralSection />)
    expect(screen.getByRole('combobox', FONT_COMBO)).toHaveTextContent(
      'settings.font_default',
    )
  })

  it('selecting a font waits for the stylesheet, then persists { fontFamily }', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    await user.click(screen.getByRole('combobox', FONT_COMBO))
    await user.click(screen.getByRole('option', { name: /Klee One/ }))
    // jsdom never fetches the stylesheet: answer the link by hand.
    await fireFontEvent('load')

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ fontFamily: 'klee-one' }),
    )
    expect(toastError).not.toHaveBeenCalled()
  })

  it('a font that fails to load is not saved, restores the previous family and toasts once', async () => {
    seedSettings({ fontFamily: 'klee-one' })
    const { user } = renderWithProviders(<GeneralSection />)

    await user.click(screen.getByRole('combobox', FONT_COMBO))
    await user.click(
      screen.getByRole('option', { name: /Zen Kaku Gothic New/ }),
    )
    await fireFontEvent('error')

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('settings.font_load_failed'),
    )
    expect(lastSetSettings()).toBeUndefined()
    expect(document.getElementById('app-font')?.getAttribute('href')).toContain(
      'family=Klee+One',
    )
  })

  it('selecting Default while a font is loading cancels it and persists Default', async () => {
    // setSettings merges, so the leaked family from earlier tests must be
    // cleared explicitly for this test to start from Default.
    seedSettings({ fontFamily: undefined })
    const { user } = renderWithProviders(<GeneralSection />)

    await user.click(screen.getByRole('combobox', FONT_COMBO))
    await user.click(screen.getByRole('option', { name: /Klee One/ }))
    const pendingLink = document.getElementById('app-font')

    await user.click(screen.getByRole('combobox', FONT_COMBO))
    await user.click(
      screen.getByRole('option', { name: 'settings.font_default' }),
    )

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ fontFamily: 'default' }),
    )
    expect(
      mockInvoke.mock.calls.filter((c: unknown[]) => c[0] === 'patch_settings'),
    ).toHaveLength(1)
    expect(toastError).not.toHaveBeenCalled()
    expect(document.getElementById('app-font')).toBeNull()

    // The stale Klee One load still succeeds; it must not overwrite Default.
    await act(async () => {
      pendingLink!.dispatchEvent(new Event('load'))
    })
    expect(lastSetSettings()).toMatchObject({ fontFamily: 'default' })
  })

  it('re-selecting the current font is a no-op', async () => {
    seedSettings({ fontFamily: 'klee-one' })
    const { user } = renderWithProviders(<GeneralSection />)

    await user.click(screen.getByRole('combobox', FONT_COMBO))
    await user.click(screen.getByRole('option', { name: /Klee One/ }))

    expect(document.getElementById('app-font')).toBeNull()
    expect(lastSetSettings()).toBeUndefined()
    expect(toastError).not.toHaveBeenCalled()
  })

  it('shows the stored font label in the trigger', () => {
    seedSettings({ fontFamily: 'klee-one' })
    renderWithProviders(<GeneralSection />)

    expect(screen.getByRole('combobox', FONT_COMBO)).toHaveTextContent(
      'Klee One',
    )
  })

  it('loads the preview stylesheet with the localized sample when the list opens', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    await user.click(screen.getByRole('combobox', FONT_COMBO))

    expect(
      document.getElementById('font-previews')?.getAttribute('href'),
    ).toContain('settings.font_preview_sample')
  })

  it('a newer pick after remounting supersedes an in-flight pick', async () => {
    seedSettings({ fontFamily: undefined })
    const first = renderWithProviders(<GeneralSection />)
    await first.user.click(screen.getByRole('combobox', FONT_COMBO))
    await first.user.click(
      screen.getByRole('option', { name: /Zen Kaku Gothic New/ }),
    )
    first.unmount()

    const second = renderWithProviders(<GeneralSection />)
    await second.user.click(screen.getByRole('combobox', FONT_COMBO))
    await second.user.click(screen.getByRole('option', { name: /Klee One/ }))
    await fireFontEvent('load')

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ fontFamily: 'klee-one' }),
    )
    const patches = mockInvoke.mock.calls
      .filter((c: unknown[]) => c[0] === 'patch_settings')
      .map(
        (c: unknown[]) =>
          (c[1] as { patch: Partial<Settings> }).patch.fontFamily,
      )
    expect(patches).toEqual(['klee-one'])
  })

  it('selecting the default persists { fontFamily: "default" }', async () => {
    seedSettings({ fontFamily: 'klee-one' })
    const { user } = renderWithProviders(<GeneralSection />)

    await user.click(screen.getByRole('combobox', FONT_COMBO))
    await user.click(
      screen.getByRole('option', { name: 'settings.font_default' }),
    )

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ fontFamily: 'default' }),
    )
  })

  it('renders the seeded language in the select', () => {
    seedSettings()
    renderWithProviders(<GeneralSection />)

    expect(
      screen.getByRole('combobox', { name: 'settings.language_label' }),
    ).toHaveTextContent('日本語')
  })

  it('changing the language persists exactly one {language} patch', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    const langSelect = screen.getByRole('combobox', {
      name: 'settings.language_label',
    })
    await user.click(langSelect)
    await user.click(screen.getByRole('option', { name: 'English' }))

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ language: 'en' }),
    )
    // The double-persist of the old form (updateLanguage + saveByForm) is
    // gone: only the single updateLanguage patch reaches the backend.
    const patches = mockInvoke.mock.calls.filter(
      (c: unknown[]) => c[0] === 'patch_settings',
    )
    expect(patches).toHaveLength(1)
    // Success is silent across all settings controls — no toast.
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('saves the startup page choice without a success toast', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    await user.click(
      screen.getByRole('combobox', { name: 'settings.startupPage_label' }),
    )
    await user.click(screen.getByRole('option', { name: 'nav.downloads' }))

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ startupPage: '/downloads' }),
    )
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('saves "last" when the last-opened option is chosen', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    await user.click(
      screen.getByRole('combobox', { name: 'settings.startupPage_label' }),
    )
    await user.click(
      screen.getByRole('option', { name: 'settings.startupPage_lastOpened' }),
    )

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ startupPage: 'last' }),
    )
  })

  it('shows the last-opened label when it is the startup page', () => {
    seedSettings({ startupPage: 'last' })
    renderWithProviders(<GeneralSection />)

    expect(
      screen.getByRole('combobox', { name: 'settings.startupPage_label' }),
    ).toHaveTextContent('settings.startupPage_lastOpened')
  })

  it('shows the video-search entry as the startup page when unset or legacy', () => {
    // setSettings merges, so undefined must be seeded explicitly (earlier
    // tests leave '/downloads' behind); the trigger must display the
    // '/popular' default (pre-change: '/search'), never an empty value.
    seedSettings({ startupPage: undefined })
    const { unmount } = renderWithProviders(<GeneralSection />)

    expect(
      screen.getByRole('combobox', { name: 'settings.startupPage_label' }),
    ).toHaveTextContent('nav.videoSearch')
    unmount()

    // Pre-/popular settings.json stored '/video-search'; display
    // normalizes it while the stored value itself is left untouched.
    seedSettings({ startupPage: '/video-search' })
    renderWithProviders(<GeneralSection />)

    expect(
      screen.getByRole('combobox', { name: 'settings.startupPage_label' }),
    ).toHaveTextContent('nav.videoSearch')
    expect(store.getState().settings.startupPage).toBe('/video-search')
  })

  it('offers every enabled startup page from the registry', async () => {
    // Guards drift: options derive from the page registry (Radix
    // options carry no `value` attribute in the DOM, so labels are the
    // observable). /video-search is intentionally absent — it is a
    // transient results page owned by the /popular entry — and so is
    // /settings.
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    await user.click(
      screen.getByRole('combobox', { name: 'settings.startupPage_label' }),
    )

    const labels = screen.getAllByRole('option').map((o) => o.textContent)
    expect(labels).not.toContain('nav.settings')
    expect(labels).not.toContain('settings.title')
    expect([...labels].sort()).toEqual(
      [
        'settings.startupPage_lastOpened',
        ...PAGE_DEFS.filter((def) => pageKey(def) !== '/settings').map(
          (def) => def.labelKey,
        ),
      ].sort(),
    )
  })

  it('excludes disabled pages from the startup options and display', async () => {
    // '/popular' hidden: not among the options, and the trigger falls
    // back to the first enabled option (/search) instead of an empty
    // value — IndexPage owns the actual launch redirect.
    seedSettings({ startupPage: '/popular', disabledPages: ['/popular'] })
    const { user } = renderWithProviders(<GeneralSection />)

    const trigger = screen.getByRole('combobox', {
      name: 'settings.startupPage_label',
    })
    expect(trigger).toHaveTextContent('nav.search')

    await user.click(trigger)
    const labels = screen.getAllByRole('option').map((o) => o.textContent)
    expect(labels).not.toContain('nav.videoSearch')
    expect(labels).toContain('nav.search')
    expect(labels).toContain('settings.startupPage_lastOpened')
  })

  it('changing the theme persists the new theme', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    const dark = screen.getByText('settings.theme_dark').closest('button')!
    await user.click(dark as HTMLElement)

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ theme: 'dark' }),
    )
  })

  it('changing the theme preset persists the new preset', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    const trigger = screen
      .getByText('settings.theme_bilibili')
      .closest('button')!
    await user.click(trigger as HTMLElement)
    const blue = screen
      .getByText('settings.theme_bilibili-blue')
      .closest('button')!
    await user.click(blue as HTMLElement)

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ themePreset: 'bilibili-blue' }),
    )
  })

  it('persists a tweakcn preset selection', async () => {
    seedSettings({ themePreset: 'bilibili-blue' })
    const { user } = renderWithProviders(<GeneralSection />)

    const trigger = screen
      .getByText('settings.theme_bilibili-blue')
      .closest('button')!
    await user.click(trigger as HTMLElement)
    const catppuccin = screen
      .getByText('settings.theme_catppuccin')
      .closest('button')!
    await user.click(catppuccin as HTMLElement)

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ themePreset: 'catppuccin' }),
    )
  })

  it('toggling the app-bar preset button persists the setting', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    const section = screen
      .getByText('settings.showAppBarThemePreset_label')
      .closest('div.flex.items-center.justify-between')!
    await user.click(
      section.querySelector('button[role="switch"]') as HTMLElement,
    )

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({
        showAppBarThemePreset: false,
      }),
    )
  })

  it('toggling settings.close_to_tray_label persists it', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    const section = screen
      .getByText('settings.close_to_tray_label')
      .closest('div.flex.items-center.justify-between')!
    await user.click(
      section.querySelector('button[role="switch"]') as HTMLElement,
    )

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ closeToTray: false }),
    )
  })

  it('toggling a saved-off settings.close_to_tray_label back on persists true', async () => {
    seedSettings({ closeToTray: false })
    const { user } = renderWithProviders(<GeneralSection />)

    const section = screen
      .getByText('settings.close_to_tray_label')
      .closest('div.flex.items-center.justify-between')!
    const toggle = section.querySelector('button[role="switch"]')!
    expect(toggle).toHaveAttribute('aria-checked', 'false')

    await user.click(toggle)

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ closeToTray: true }),
    )
  })

  it('persists the font size picked with the slider keyboard', async () => {
    seedSettings({ fontSize: 14 })
    const { user } = renderWithProviders(<GeneralSection />)

    // Radix Slider: focus a thumb then step with the arrow keys
    const thumbs = screen.getAllByRole('slider')
    await user.click(thumbs[0]!)
    await user.keyboard('{ArrowRight}')

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ fontSize: 15 }),
    )
  })

  it.each<[Platform, string]>([
    ['linux', 'Ctrl'],
    ['macos', '⌘'],
  ])('hints the %s-native modifier for font size', (os, mod) => {
    seedSettings()
    vi.mocked(platform).mockReturnValue(os)
    try {
      renderWithProviders(<GeneralSection />)

      const row = screen
        .getByText('settings.font_size_label')
        .closest('div.flex.items-center.justify-between')!
      expect(row.querySelector('[data-slot="kbd"]')).toHaveTextContent(mod)
    } finally {
      vi.mocked(platform).mockReturnValue('linux')
    }
  })

  it('toggling settings.show_github_stars_label persists it', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    const section = screen
      .getByText('settings.show_github_stars_label')
      .closest('div.flex.items-center.justify-between')!
    await user.click(
      section.querySelector('button[role="switch"]') as HTMLElement,
    )

    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ showGithubStars: false }),
    )
  })

  it('no longer renders the removed skip-splash-animation row', () => {
    seedSettings()
    renderWithProviders(<GeneralSection />)

    // The setting was removed wholesale (key gone from all locales); if the
    // row ever came back, t() would echo the deleted key verbatim.
    expect(
      screen.queryByText('settings.skip_splash_animation_label'),
    ).toBeNull()
  })

  it('renders one divider per group boundary', () => {
    seedSettings()
    const { container } = renderWithProviders(<GeneralSection />)

    // One after the general toggles, one before the page-visibility
    // block.
    expect(container.querySelectorAll('[data-slot="separator"]')).toHaveLength(
      2,
    )
  })

  it('offers visibility toggles for hideable pages only', () => {
    seedSettings()
    const { container } = renderWithProviders(<GeneralSection />)

    const switches = container.querySelectorAll(
      'button[role="switch"][id^="page-visibility-"]',
    )
    expect(switches).toHaveLength(TOGGLEABLE_PAGES.length)
    // Required pages never get a toggle.
    expect(
      container.querySelector(
        '#page-visibility-search, #page-visibility-downloads, #page-visibility-settings',
      ),
    ).toBeNull()
  })

  it('toggling a page off and on persists the disabledPages list', async () => {
    seedSettings()
    const { user } = renderWithProviders(<GeneralSection />)

    // The GIF toggle row: its label also disambiguates from the
    // startup-page trigger, which never shows 'nav.gif'.
    const gifRow = () =>
      screen
        .getByText('nav.gif')
        .closest('div.flex.items-center.justify-between')!
    await user.click(
      gifRow().querySelector('button[role="switch"]') as HTMLElement,
    )
    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ disabledPages: ['/gif'] }),
    )

    // Re-query: the merged settings re-render may rebuild the row.
    await user.click(
      gifRow().querySelector('button[role="switch"]') as HTMLElement,
    )
    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({ disabledPages: [] }),
    )
  })

  it('toggling a second page off keeps the already-disabled entry', async () => {
    seedSettings({ disabledPages: ['/trim'] })
    const { user } = renderWithProviders(<GeneralSection />)

    const gifSwitch = () =>
      screen
        .getByText('nav.gif')
        .closest('div.flex.items-center.justify-between')!
        .querySelector('button[role="switch"]') as HTMLElement
    await user.click(gifSwitch())

    // Appends instead of replacing; no duplicate-key path here.
    await waitFor(() =>
      expect(lastSetSettings()).toMatchObject({
        disabledPages: ['/trim', '/gif'],
      }),
    )
  })
})
