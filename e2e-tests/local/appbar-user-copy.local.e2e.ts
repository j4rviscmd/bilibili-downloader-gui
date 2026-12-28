/**
 * LOCAL-REAL E2E: the AppBar user-name tooltip copies the full user name.
 *
 * The AppBar shows the logged-in name masked (last 3 characters replaced);
 * the full name appears only inside the hover tooltip, which carries a
 * Copy button.
 *
 * tauri-webdriver's pointer actions reach the page as mouse events only
 * (no pointer events), so the Radix tooltip is opened with a dispatched
 * pointermove (same approach as delogo.local.e2e.ts). The clipboard write
 * is captured in-page: reading the real clipboard back from WKWebView
 * needs a permission prompt the run cannot answer.
 *
 * Structural selectors only — the run shares the developer's real
 * settings.json (any language). Requires a logged-in Firefox profile.
 */

import { expect } from 'chai'

import {
  dismissThemeOnboardingIfPresent,
  saveScreenshot,
  tauriInvoke,
  waitForMainUI,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

/** Window scratch slot holding the last text handed to clipboard.writeText. */
type CopiedSlot = { __e2eCopied?: string }

describe('local real app: AppBar user name copy', () => {
  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
  })

  it('copies the full user name from the tooltip', async () => {
    const user = await tauriInvoke<{
      data: { isLogin: boolean; uname?: string }
    }>('fetch_user')
    expect(
      user.data.isLogin,
      'Real Firefox cookies are not logged in (expired or logged out). ' +
        'Log in to bilibili.com in Firefox, then rerun.',
    ).to.be.true
    const uname = user.data.uname ?? ''
    expect(uname).to.have.lengthOf.at.least(1)

    await browser.execute(() => {
      const slot = window as unknown as CopiedSlot
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: (text: string) => {
            slot.__e2eCopied = text
            return Promise.resolve()
          },
        },
        configurable: true,
      })
    })

    const trigger = await browser.$(S.APPBAR_USER_NAME)
    await trigger.waitForExist({ timeout: 15_000 })
    await browser.execute((selector: string) => {
      const el = document.querySelector(selector)
      if (!(el instanceof HTMLElement)) {
        throw new Error('AppBar user name not found')
      }
      el.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          pointerId: 1,
          pointerType: 'mouse',
          isPrimary: true,
        }),
      )
    }, S.APPBAR_USER_NAME)

    const copyButton = await browser.$(S.APPBAR_USER_COPY)
    await copyButton.waitForExist({ timeout: 10_000 })
    await browser.pause(500)
    await saveScreenshot('local', 'appbar-user-copy-tooltip')

    await copyButton.click()
    await browser.waitUntil(
      async () => (await copyButton.getAttribute('data-copied')) === 'true',
      { timeout: 5_000, timeoutMsg: 'copy confirmation never showed' },
    )

    const copied = await browser.execute(
      () => (window as unknown as CopiedSlot).__e2eCopied,
    )
    expect(copied).to.equal(uname)
  })
})
