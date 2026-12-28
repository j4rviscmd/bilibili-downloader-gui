/**
 * LOCAL-REAL E2E: the Google Fonts family picker on Settings → General —
 * picking a family inserts its stylesheet and the --app-font-pick override
 * and persists `fontFamily`; returning to the default removes both.
 *
 * The run shares the developer's real settings.json: it starts from an
 * unset or "default" `fontFamily` and leaves it as "default". Family names
 * are never localized, so options are located by their label; the computed
 * font-family list needs no network (it reflects the declared stack, not
 * the loaded faces).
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

/** Font-family options are English family names (not localized). */
const M_PLUS_ONE_OPTION = '//div[@role="option"]//*[text()="M PLUS 1"]'
/** The Default item is the first option (its text is localized). */
const FIRST_OPTION = '(//div[@role="option"])[1]'

describe('local real app: Google Fonts family picker', () => {
  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
  })

  it('boots with the default font family', async () => {
    expect([undefined, 'default']).to.include(
      (await readPersistedSettings()).fontFamily,
    )
  })

  it('picking a font applies it to the document and persists', async () => {
    await gotoFontRow()
    await (await browser.$(FONT_TRIGGER)).click()
    const option = await browser.$(M_PLUS_ONE_OPTION)
    await option.waitForExist({ timeout: 10_000 })
    await option.click()

    await browser.waitUntil(
      async () => (await readPersistedSettings()).fontFamily === 'm-plus-1',
      { timeout: 20_000, timeoutMsg: 'fontFamily was never persisted' },
    )

    const applied = await readAppliedFont()
    expect(applied.href).to.include('family=M+PLUS+1')
    expect(applied.pick).to.include('M PLUS 1')
    expect(applied.pick).to.include('var(--app-font)')
    expect(applied.family.startsWith('"M PLUS 1"')).to.be.true
    await saveScreenshot('font-family', 'm-plus-1')
  })

  it('returning to the default removes the override and persists', async () => {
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
