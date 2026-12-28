/**
 * LOCAL-REAL E2E: ?p= deep links land on the requested part when the parts
 * list mounts fresh — from the empty hero and after closing the current
 * video — against the LIVE Bilibili backend.
 *
 * Never runs in CI (same rationale as the other local/ specs).
 *
 * Structural selectors only: cards are addressed by [data-part-index] and
 * checkboxes by aria-checked; never localized text.
 */

import { expect } from 'chai'

import {
  dismissThemeOnboardingIfPresent,
  saveScreenshot,
  submitVideoUrl,
  waitForMainUI,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

/** Real 41-part video (same fixture as parts-list.local.e2e.ts). */
const MULTIPART_VIDEO_URL = 'https://www.bilibili.com/video/BV12XvyBtEDF'

/** Real 91-part video (same fixture as parts-list.local.e2e.ts). */
const LARGE_VIDEO_URL = 'https://www.bilibili.com/video/BV1468g6DEWs'

/** Target of `?p=20` (1-based) — mid-list, so the sticky offset is visible. */
const TARGET_INDEX = 19

async function navigateToSearch(): Promise<void> {
  const btn = await browser.$('[data-testid="nav-search"]')
  await btn.waitForExist({ timeout: 15_000 })
  await btn.click()
}

/** Submits the ?p= deep link for the target part and waits for it to settle. */
async function submitDeepLinkAndVerify(): Promise<void> {
  await submitVideoUrl(`${MULTIPART_VIDEO_URL}?p=${TARGET_INDEX + 1}`)

  await browser.waitUntil(
    async () =>
      (await browser.$(`[data-part-index="${TARGET_INDEX}"]`)).isExisting(),
    {
      timeout: 15_000,
      timeoutMsg: `part index ${TARGET_INDEX} never rendered`,
    },
  )
  await browser.waitUntil(
    async () => {
      const geometry = await browser.execute((i: number) => {
        const card = document.querySelector(`[data-part-index="${i}"]`)
        const list = document.querySelector('[data-part-list]')
        const scroller = list?.closest('.overflow-y-auto')
        if (
          !(card instanceof HTMLElement) ||
          !(scroller instanceof HTMLElement)
        ) {
          return null
        }
        const rect = card.getBoundingClientRect()
        const stickyBottom = Array.from(
          scroller.querySelectorAll<HTMLElement>('div.sticky'),
        )
          .filter((el) => !el.classList.contains('bottom-0'))
          .reduce(
            (max, el) => Math.max(max, el.getBoundingClientRect().bottom),
            0,
          )
        return {
          top: rect.top,
          bottom: rect.bottom,
          stickyBottom,
          viewportHeight: window.innerHeight,
        }
      }, TARGET_INDEX)
      return (
        geometry !== null &&
        geometry.top >= geometry.stickyBottom &&
        geometry.bottom <= geometry.viewportHeight
      )
    },
    {
      timeout: 15_000,
      timeoutMsg: `part ${TARGET_INDEX + 1} never settled below the sticky bars`,
    },
  )

  const checked = await browser.execute((i: number) => {
    const box = document.querySelector(
      `[data-part-index="${i}"] [data-slot="checkbox"]`,
    )
    return box?.getAttribute('aria-checked') === 'true'
  }, TARGET_INDEX)
  expect(checked, `?p=${TARGET_INDEX + 1} selects part ${TARGET_INDEX + 1}`).to
    .be.true
}

describe('local real app: fresh-list ?p= deep links', () => {
  before(async () => {
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
  })

  it('deep-links from the empty hero to a freshly mounted list', async () => {
    await navigateToSearch()
    await (
      await browser.$(S.URL_HERO_TITLE)
    ).waitForExist({
      timeout: 15_000,
    })

    await submitDeepLinkAndVerify()
    await saveScreenshot('local', 'parts-list-deeplink-fresh-hero')
  })

  it('deep-links after closing the current video', async () => {
    await navigateToSearch()
    await submitVideoUrl(LARGE_VIDEO_URL)
    await browser.waitUntil(
      async () =>
        (await browser.getUrl()).includes(encodeURIComponent(LARGE_VIDEO_URL)),
      { timeout: 30_000, timeoutMsg: 'large video never landed' },
    )

    const clear = await browser.$('[data-testid="clear-url"]')
    await clear.waitForExist({ timeout: 10_000 })
    await clear.click()
    await (
      await browser.$(S.URL_HERO_TITLE)
    ).waitForExist({
      timeout: 15_000,
    })

    await submitDeepLinkAndVerify()
    await saveScreenshot('local', 'parts-list-deeplink-after-close')
  })
})
