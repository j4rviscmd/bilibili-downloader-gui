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

import {
  clickVisible,
  dismissThemeOnboardingIfPresent,
  saveScreenshot,
  setupDownloadEnv,
  submitVideoUrl,
  teardownDownloadEnv,
  waitForMainUI,
  type DownloadEnv,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

const CM_VIDEO_URL = 'https://www.bilibili.com/video/BV1FV411d7u7'

describe('local real app: history holds one entry per page', () => {
  before(async () => {
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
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

    await clickVisible(S.APPBAR_BACK)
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

describe('local real app: settings deep-links hold one entry per page', () => {
  let env: DownloadEnv

  async function assertDeepLinkHoldsOneEntry(
    linkSelector: string,
    anchorSelector: string,
  ): Promise<void> {
    const settings = await browser.$('[data-testid="nav-settings"]')
    await settings.waitForClickable({ timeout: 15_000 })
    await settings.click()
    await browser.waitUntil(
      async () => (await browser.getUrl()).includes('/settings'),
      { timeout: 15_000, timeoutMsg: 'expected /settings via the sidebar' },
    )

    const link = await browser.$(linkSelector)
    await link.waitForExist({ timeout: 10_000 })
    await link.click()
    await (await browser.$(anchorSelector)).waitForExist({ timeout: 15_000 })
    await link.click()
    await link.click()

    await clickVisible(S.APPBAR_BACK)
    await browser.waitUntil(
      async () => !(await browser.getUrl()).includes('/settings'),
      { timeout: 10_000, timeoutMsg: 'expected one back to leave /settings' },
    )
  }

  before(async () => {
    await waitForMainUI()
    env = await setupDownloadEnv()
    const search = await browser.$('[data-testid="nav-search"]')
    await search.waitForExist({ timeout: 15_000 })
    await search.click()
    await submitVideoUrl(CM_VIDEO_URL)
    const dock = await browser.$(S.DOWNLOAD_DOCK_BUTTON)
    await dock.waitForClickable({ timeout: 10_000 })
    await dock.click()
    await (
      await browser.$('[data-testid="concurrency-link"]')
    ).waitForExist({ timeout: 30_000 })
  })

  after(async () => {
    await browser.waitUntil(
      async () =>
        (await browser.$$(`${S.QUEUE_BOTTOM_BAR} [data-slot="avatar"]`))
          .length === 0,
      {
        timeout: 300_000,
        interval: 1_000,
        timeoutMsg: 'expected the queue to go idle (no active avatars)',
      },
    )
    await teardownDownloadEnv(env)
  })

  it('concurrency deep-link re-clicks from /settings hold one entry', async () => {
    await assertDeepLinkHoldsOneEntry(
      '[data-testid="concurrency-link"]',
      '#setting-max-concurrent-downloads',
    )
    await saveScreenshot('local', '13a-history-dedupe-concurrency-deeplink')
  })

  it('speed-limit deep-link re-clicks from /settings hold one entry', async () => {
    await assertDeepLinkHoldsOneEntry(
      '[data-testid="speed-limit-link"]',
      '#setting-speed-limit',
    )
    await saveScreenshot('local', '13b-history-dedupe-speed-limit-deeplink')
  })
})
