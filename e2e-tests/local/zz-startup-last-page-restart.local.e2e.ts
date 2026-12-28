import { expect } from 'chai'

import {
  dismissThemeOnboardingIfPresent,
  saveScreenshot,
  waitForMainUI,
} from '../helpers/app.helpers'

describe('local real app: last-opened startup page (restart)', () => {
  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
  })

  it('boots on the page that was open last', async () => {
    const currentUrl = await browser.getUrl()
    expect(currentUrl).to.include('/downloads')
    await saveScreenshot('startup-last-page', '02-restarted')
  })
})
