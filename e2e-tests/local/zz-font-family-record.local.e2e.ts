/**
 * LOCAL-REAL E2E: record half of the persisted-font restart pair — pick
 * M PLUS 1 in Settings and leave it persisted for the restart spec.
 *
 * Why zz-: leaves a non-default fontFamily in the live settings.json until
 * zz-font-family-restart resets it (the wdio.local.conf.ts backup restores
 * the original file at run end).
 */

import {
  dismissThemeOnboardingIfPresent,
  FONT_TRIGGER,
  gotoFontRow,
  readPersistedSettings,
  saveScreenshot,
  waitForMainUI,
} from '../helpers/app.helpers'

/** Font-family options are English family names (not localized). */
const M_PLUS_ONE_OPTION = '//div[@role="option"]//*[text()="M PLUS 1"]'

describe('local real app: persisted font family (record)', () => {
  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
  })

  it('picks M PLUS 1 and persists it', async () => {
    await gotoFontRow()
    await (await browser.$(FONT_TRIGGER)).click()
    const option = await browser.$(M_PLUS_ONE_OPTION)
    await option.waitForExist({ timeout: 10_000 })
    await option.click()

    await browser.waitUntil(
      async () => (await readPersistedSettings()).fontFamily === 'm-plus-1',
      { timeout: 20_000, timeoutMsg: 'fontFamily was never persisted' },
    )
    await saveScreenshot('font-family', '01-recorded')
  })
})
