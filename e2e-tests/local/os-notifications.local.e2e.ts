import { expect } from 'chai'

import {
  dismissThemeOnboardingIfPresent,
  tauriInvoke,
  waitForMainUI,
} from '../helpers/app.helpers'

const NAV_SETTINGS = '[data-testid="nav-settings"]'
const NOTIFICATIONS_CATEGORY = '[data-category="notifications"]'
const COMPLETE_SWITCH = '[data-testid="os-notify-complete-switch"]'
const ERROR_SWITCH = '[data-testid="os-notify-error-switch"]'

type Prefs = {
  notifyOnDownloadComplete?: boolean
  notifyOnError?: boolean
}

async function prefs(): Promise<Prefs> {
  return tauriInvoke<Prefs>('get_settings')
}

describe('local real app: OS notification settings', () => {
  let saved: Prefs | undefined

  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    await dismissThemeOnboardingIfPresent()
    saved = await prefs()
  })

  after(async () => {
    if (!saved) return
    await tauriInvoke('patch_settings', {
      patch: {
        notifyOnDownloadComplete: saved.notifyOnDownloadComplete ?? true,
        notifyOnError: saved.notifyOnError ?? true,
      },
    }).catch(() => undefined)
  })

  it('toggles both OS notification switches and persists them', async () => {
    const nav = await browser.$(NAV_SETTINGS)
    await nav.waitForExist({ timeout: 15_000 })
    await nav.click()
    const category = await browser.$(NOTIFICATIONS_CATEGORY)
    await category.waitForExist({ timeout: 15_000 })
    await category.click()
    const initial = saved ?? (await prefs())

    const completeSwitch = await browser.$(COMPLETE_SWITCH)
    await completeSwitch.waitForExist({ timeout: 15_000 })
    await browser.waitUntil(
      async () =>
        (await completeSwitch.getAttribute('aria-checked')) ===
        String(initial.notifyOnDownloadComplete ?? true),
      {
        timeout: 10_000,
        timeoutMsg:
          'complete switch (os-notify-complete-switch) never showed the persisted state',
      },
    )
    await completeSwitch.click()
    const expectedComplete = !(initial.notifyOnDownloadComplete ?? true)
    await browser.waitUntil(
      async () => (await prefs()).notifyOnDownloadComplete === expectedComplete,
      {
        timeout: 15_000,
        timeoutMsg:
          'notifyOnDownloadComplete (os-notify-complete-switch) never persisted after toggling',
      },
    )

    const errorSwitch = await browser.$(ERROR_SWITCH)
    await errorSwitch.waitForExist({ timeout: 15_000 })
    await browser.waitUntil(
      async () =>
        (await errorSwitch.getAttribute('aria-checked')) ===
        String(initial.notifyOnError ?? true),
      {
        timeout: 10_000,
        timeoutMsg:
          'error switch (os-notify-error-switch) never showed the persisted state',
      },
    )
    await errorSwitch.click()
    const expectedError = !(initial.notifyOnError ?? true)
    await browser.waitUntil(
      async () => (await prefs()).notifyOnError === expectedError,
      {
        timeout: 15_000,
        timeoutMsg:
          'notifyOnError (os-notify-error-switch) never persisted after toggling',
      },
    )

    expect((await prefs()).notifyOnDownloadComplete).to.equal(expectedComplete)
    expect((await prefs()).notifyOnError).to.equal(expectedError)
  })
})
