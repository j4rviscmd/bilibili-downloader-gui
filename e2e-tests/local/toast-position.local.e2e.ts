import {
  dismissThemeOnboardingIfPresent,
  saveScreenshot,
  tauriInvoke,
  waitForMainUI,
} from '../helpers/app.helpers'

const NAV_SETTINGS = '[data-testid="nav-settings"]'
const NOTIFICATIONS_CATEGORY = '[data-category="notifications"]'
const POSITION_SELECT = '[data-testid="toast-position-select"]'
const TOP_LEFT_OPTION = '[data-testid="toast-position-option-top-left"]'
const HIGHLIGHTED_ITEM = '[data-slot="select-item"][data-highlighted]'
const TEST_BUTTON = '[data-testid="toast-test-button"]'
const TOP_LEFT_TOAST =
  '.Toastify__toast-container--top-left .Toastify__toast[data-in="true"]'

async function waitForFocus(selector: string): Promise<void> {
  await browser.waitUntil(
    async () => (await browser.$$(`${selector}[data-highlighted]`)).length > 0,
    { timeout: 5_000, timeoutMsg: `${selector} never received focus` },
  )
}

async function toastPosition(): Promise<string | undefined> {
  const settings = await tauriInvoke<{ toastPosition?: string }>('get_settings')
  return settings.toastPosition
}

describe('local real app: toast position setting', () => {
  let originalToastPosition: string | undefined

  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    await dismissThemeOnboardingIfPresent()
    originalToastPosition = await toastPosition()
  })

  after(async () => {
    await tauriInvoke('patch_settings', {
      patch: { toastPosition: originalToastPosition ?? 'bottom-right' },
    }).catch(() => undefined)
  })

  it('choosing top-left persists it and the test toast appears there', async () => {
    const btn = await browser.$(NAV_SETTINGS)
    await btn.waitForExist({ timeout: 15_000 })
    await btn.click()
    const cat = await browser.$(NOTIFICATIONS_CATEGORY)
    await cat.waitForExist({ timeout: 15_000 })
    await cat.click()
    const select = await browser.$(POSITION_SELECT)
    await select.waitForExist({ timeout: 15_000 })
    await browser.pause(1_500)

    await browser.execute((selector: string) => {
      ;(document.querySelector(selector) as HTMLElement | null)?.focus()
    }, POSITION_SELECT)
    await browser.keys('ArrowDown')
    await (await browser.$(TOP_LEFT_OPTION)).waitForExist({ timeout: 5_000 })
    // Why: Radix Select moves focus to the selected item only once the
    // listbox is positioned; focusing the option earlier gets stolen back,
    // so key-driven selection can silently no-op.
    await waitForFocus(HIGHLIGHTED_ITEM)
    await browser.execute((selector: string) => {
      ;(document.querySelector(selector) as HTMLElement | null)?.focus()
    }, TOP_LEFT_OPTION)
    await waitForFocus(TOP_LEFT_OPTION)
    await browser.keys('Enter')

    await browser.waitUntil(
      async () => (await toastPosition()) === 'top-left',
      { timeout: 15_000, timeoutMsg: 'toastPosition never became top-left' },
    )

    const testButton = await browser.$(TEST_BUTTON)
    await testButton.waitForExist({ timeout: 15_000 })
    await testButton.click()
    await browser.waitUntil(
      async () => (await browser.$(TOP_LEFT_TOAST)).isExisting(),
      { timeout: 10_000, timeoutMsg: 'no toast appeared at the top-left' },
    )
    // Why: a toast finishes its 0.5s show animation before it is fully
    // visible; this waits for the animation to settle before the screenshot.
    await browser.pause(600)
    await saveScreenshot('local', 'toast-position')
  })
})
