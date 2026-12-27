/**
 * LOCAL-REAL E2E: the back/forward history holds one entry per page —
 * re-clicking the nav control of the page already open must not stack a
 * duplicate entry (the router drops pushes to the exact current URL).
 *
 * Never runs in CI (same rationale as the other local/ specs, see
 * url-download.local.e2e.ts).
 *
 * Structural selectors only — never match on localized aria-labels or
 * visible text, because this run shares the developer's real
 * settings.json (any language).
 */

import { saveScreenshot, waitForMainUI } from '../helpers/app.helpers'

describe('local real app: history holds one entry per page', () => {
  before(async () => {
    await waitForMainUI()
  })

  it('does not stack /settings entries when the settings nav is re-clicked', async () => {
    // Establish a known page first: the app may open on the last page,
    // which could already be /settings.
    const downloads = await browser.$('[data-testid="nav-downloads"]')
    await downloads.waitForExist({ timeout: 15_000 })
    await downloads.click()
    await browser.waitUntil(
      async () => (await browser.getUrl()).includes('/downloads'),
      { timeout: 15_000, timeoutMsg: 'expected /downloads' },
    )

    const settings = await browser.$('[data-testid="nav-settings"]')
    await settings.click()
    await browser.waitUntil(
      async () => (await browser.getUrl()).includes('/settings'),
      { timeout: 15_000, timeoutMsg: 'expected /settings' },
    )
    await settings.click()
    await settings.click()

    const back = await browser.$('[data-testid="history-back"]')
    await back.click()
    await browser.waitUntil(
      async () => (await browser.getUrl()).includes('/downloads'),
      {
        timeout: 10_000,
        timeoutMsg: 'expected one back to leave /settings',
      },
    )
    await saveScreenshot('local', '13-history-dedupe-settings')
  })
})
