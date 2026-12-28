/**
 * LOCAL-REAL E2E: restart half of the persisted-font pair — a fresh launch
 * applies the saved fontFamily from settings.json at boot (App mounts
 * useFontFamilyEffect), then returning to Default clears it again.
 */

import { expect } from 'chai'

import {
  dismissThemeOnboardingIfPresent,
  FONT_TRIGGER,
  gotoFontRow,
  readAppliedFont,
  readPersistedSettings,
  saveScreenshot,
  waitForMainUI,
} from '../helpers/app.helpers'

/** The Default item is the first option (its text is localized). */
const FIRST_OPTION = '(//div[@role="option"])[1]'

describe('local real app: persisted font family (restart)', () => {
  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
  })

  it('applies the persisted font family at boot', async () => {
    await browser.waitUntil(
      async () =>
        (await readAppliedFont()).href?.includes('family=M+PLUS+1') ?? false,
      { timeout: 15_000, timeoutMsg: 'the saved font was not applied at boot' },
    )

    const applied = await readAppliedFont()
    expect(applied.pick).to.include('M PLUS 1')
    expect(applied.pick).to.include('var(--app-font)')
    expect(applied.family.startsWith('"M PLUS 1"')).to.be.true
    await saveScreenshot('font-family', '02-restarted')
  })

  it('returning to the default persists and removes the override', async () => {
    await gotoFontRow()
    await (await browser.$(FONT_TRIGGER)).click()
    const option = await browser.$(FIRST_OPTION)
    await option.waitForExist({ timeout: 10_000 })
    await option.click()

    await browser.waitUntil(
      async () => (await readPersistedSettings()).fontFamily === 'default',
      { timeout: 15_000, timeoutMsg: 'fontFamily was never reset' },
    )

    const applied = await readAppliedFont()
    expect(applied.href).to.be.null
    expect(applied.pick).to.equal('')
    expect(applied.family.includes('M PLUS 1')).to.be.false
  })
})
