/**
 * LOCAL-REAL E2E: the font-size shortcut toast keeps reporting the
 * current size while the shortcut is pressed repeatedly.
 *
 * Cmd/Ctrl + +/- resizes the UI and shows a toast carrying the new size.
 * Every press shares one toast id: a press while the toast is shown must
 * update its text and restart its timer, and a press after it closed must
 * show a new one. react-toastify keeps a closed toast registered until
 * its exit animation ends and silently drops a same-id call meanwhile,
 * which left the text stale or showed nothing at all.
 *
 * The spec moves fontSize through the app's own shortcut path; the
 * persisted value is patched back afterwards. It skips when the persisted
 * size leaves no room for three growth steps. Structural selectors only —
 * the run shares the developer's real settings.json (any language).
 */

import { expect } from 'chai'

import {
  PRIMARY_MODIFIER,
  dismissThemeOnboardingIfPresent,
  saveScreenshot,
  tauriInvoke,
  waitForMainUI,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

// Note: mirrors the app's bounds in src/features/settings/lib/fontSize.ts
// (default 14px, max 20px, one 1px step per press); keep in sync.
const FONT_SIZE_DEFAULT = 14
const FONT_SIZE_MAX = 20

/** Presses Cmd/Ctrl + `=` once, growing the UI by one font-size step. */
async function pressGrowShortcut(): Promise<void> {
  // Note: the app's keydown handler accepts both `+` and `=` for a grow
  // step (src/features/settings/hooks/useFontSizeShortcuts.ts), so the
  // unshifted `=` drives the shortcut even though docs say `+`.
  await browser.keys([PRIMARY_MODIFIER, '='])
}

/** Texts of the on-screen toasts reporting a font size ("<n>px"). */
async function fontSizeToasts(): Promise<string[]> {
  return browser.execute(
    (selector) =>
      Array.from(document.querySelectorAll(selector))
        .map((toast) => toast.textContent ?? '')
        .filter((text) => /\d+px/.test(text)),
    `${S.TOAST}[data-in="true"]`,
  )
}

/** Waits until exactly one on-screen font-size toast shows `size`. */
async function waitForFontSizeToast(
  size: number,
  message: string,
): Promise<void> {
  await browser.waitUntil(
    async () => {
      const texts = await fontSizeToasts()
      return texts.length === 1 && texts[0]!.includes(`${size}px`)
    },
    { timeout: 5_000, timeoutMsg: message, interval: 100 },
  )
}

describe('local real app: font-size shortcut toast', () => {
  let originalFontSize = FONT_SIZE_DEFAULT

  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    await dismissThemeOnboardingIfPresent()
    const settings = await tauriInvoke<{ fontSize?: number }>('get_settings')
    originalFontSize = settings.fontSize ?? FONT_SIZE_DEFAULT
  })

  after(async () => {
    await tauriInvoke('patch_settings', {
      patch: { fontSize: originalFontSize },
    }).catch(() => undefined)
  })

  it('refreshes the shared toast on every press and shows it again after it closed', async function () {
    if (originalFontSize > FONT_SIZE_MAX - 3) this.skip()
    const grown = (steps: number) => originalFontSize + steps
    const startedAt = Date.now()
    const pauseUntil = (at: number) =>
      browser.pause(Math.max(0, at - Date.now()))

    await pressGrowShortcut()
    await waitForFontSizeToast(grown(1), 'no toast for the first press')

    // Still inside the first toast's lifetime (0.5s enter + 1.5s timer).
    await pauseUntil(startedAt + 1_400)
    await pressGrowShortcut()
    await waitForFontSizeToast(
      grown(2),
      'toast kept the first size after the second press',
    )
    await saveScreenshot('local', 'font-size-toast')

    // Past the first press's own close (2.0s): only a restarted timer
    // keeps the toast up.
    await pauseUntil(startedAt + 2_500)
    expect(
      (await fontSizeToasts()).filter((text) => text.includes(`${grown(2)}px`)),
    ).to.have.lengthOf(1)

    await browser.waitUntil(
      async () => {
        const toast = await browser.$(S.TOAST)
        return (
          (await toast.isExisting()) &&
          (await toast.getAttribute('data-in')) === 'false'
        )
      },
      {
        timeout: 5_000,
        interval: 100,
        timeoutMsg: 'toast never started closing',
      },
    )
    await pressGrowShortcut()
    await waitForFontSizeToast(
      grown(3),
      'no toast for a press during the previous toast exit',
    )
  })
})
