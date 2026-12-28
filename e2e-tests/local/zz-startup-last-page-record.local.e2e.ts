import {
  dismissThemeOnboardingIfPresent,
  readPersistedSettings,
  saveScreenshot,
  tauriInvoke,
  waitForMainUI,
} from '../helpers/app.helpers'

// Why: the zz- prefix keeps these specs last — this spec persists
// startupPage='last' into the live settings.json, which is only restored
// at run end (file-level backup/restore in wdio.local.conf.ts), so an
// earlier position would flip every later spec's launch page to
// /downloads. zz-startup-last-page-restart must also run after this one.
describe('local real app: last-opened startup page (record)', () => {
  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
  })

  it('records the open page and switches the startup page to it', async () => {
    const nav = await browser.$('[data-testid="nav-downloads"]')
    await nav.waitForExist({ timeout: 15_000 })
    await nav.click()
    await browser.waitUntil(
      async () => (await browser.getUrl()).includes('/downloads'),
      { timeout: 15_000, timeoutMsg: 'navigation to /downloads did not land' },
    )
    await browser.waitUntil(
      async () =>
        (await readPersistedSettings()).lastOpenedPage === '/downloads',
      {
        timeout: 10_000,
        timeoutMsg: 'lastOpenedPage was never recorded as /downloads',
      },
    )
    await tauriInvoke('patch_settings', { patch: { startupPage: 'last' } })
    await saveScreenshot('startup-last-page', '01-recorded')
  })
})
