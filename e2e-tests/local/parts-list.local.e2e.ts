/**
 * LOCAL-REAL E2E: the URL page's parts list renders as one virtualized list
 * (no pagination, no page-scoped select toggle), every part starts selected,
 * deep links reveal the requested part, the select-all chord reaches parts
 * outside the first viewport, and a 50+ part download asks first, against
 * the LIVE Bilibili backend.
 *
 * Never runs in CI (same rationale as the other local/ specs, see
 * url-download.local.e2e.ts).
 *
 * Structural selectors only: cards are addressed by [data-part-index] and
 * checkboxes by aria-checked; never localized text (the run shares the
 * developer's real settings.json, any language).
 */

import { expect } from 'chai'

import {
  dismissThemeOnboardingIfPresent,
  pressSelectAllChord,
  saveScreenshot,
  submitVideoUrl,
  waitForMainUI,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

/**
 * Real 41-part video (Crash Course CS bilingual; part count verified via
 * the public view API at fixture time). 41 parts exceed the first viewport,
 * so the list only mounts a subset and the last part needs scrolling.
 */
const MULTIPART_VIDEO_URL = 'https://www.bilibili.com/video/BV12XvyBtEDF'

/**
 * Real 91-part video (AI tutorial; part count verified via the public view
 * API at fixture time). Every part is selected by default, so Download must
 * ask for confirmation before queuing anything (threshold: 50).
 */
const LARGE_VIDEO_URL = 'https://www.bilibili.com/video/BV1468g6DEWs'

/** Navigates to the URL page via the i18n-proof sidebar testid, then
 * loads the given real video. */
async function loadRealVideo(url: string): Promise<void> {
  const btn = await browser.$('[data-testid="nav-search"]')
  await btn.waitForExist({ timeout: 15_000 })
  await btn.click()
  const input = await browser.$(S.URL_INPUT)
  await input.waitForExist({ timeout: 10_000 })
  await submitVideoUrl(url)
}

/** Indices of the part cards currently mounted in the virtualized list. */
async function visibleCardIndices(): Promise<number[]> {
  return browser.execute(() =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-part-list] [data-part-index]',
      ),
    ).map((card) => Number(card.getAttribute('data-part-index'))),
  )
}

/** aria-checked state of every currently mounted part card checkbox. */
async function visibleCardStates(): Promise<boolean[]> {
  return browser.execute(() =>
    Array.from(
      document.querySelectorAll(
        '[data-part-list] [data-part-index] [data-slot="checkbox"]',
      ),
    ).map(
      (box) => (box as HTMLElement).getAttribute('aria-checked') === 'true',
    ),
  )
}

/** Scrolls the page scroller owning the parts list to the top or bottom. */
async function scrollPartListTo(edge: 'top' | 'bottom'): Promise<void> {
  await browser.execute((to) => {
    const list = document.querySelector('[data-part-list]')
    const scroller = list?.closest('.overflow-y-auto')
    if (scroller instanceof HTMLElement) {
      scroller.scrollTop = to === 'top' ? 0 : scroller.scrollHeight
    }
  }, edge)
}

/** Viewport geometry of the part card at 0-based `index` against the sticky headers. */
async function partGeometry(index: number) {
  return browser.execute((i: number) => {
    const card = document.querySelector(`[data-part-index="${i}"]`)
    const list = document.querySelector('[data-part-list]')
    const scroller = list?.closest('.overflow-y-auto')
    if (!(card instanceof HTMLElement) || !(scroller instanceof HTMLElement)) {
      return null
    }
    const rect = card.getBoundingClientRect()
    const stickyBottom = Array.from(
      scroller.querySelectorAll<HTMLElement>('div.sticky'),
    )
      .filter((el) => !el.classList.contains('bottom-0'))
      .reduce((max, el) => Math.max(max, el.getBoundingClientRect().bottom), 0)
    return {
      top: rect.top,
      bottom: rect.bottom,
      stickyBottom,
      viewportHeight: window.innerHeight,
    }
  }, index)
}

/** Waits until the part card at 0-based `index` is mounted. */
async function waitForPart(index: number): Promise<void> {
  await browser.waitUntil(
    async () => {
      const card = await browser.$(`[data-part-index="${index}"]`)
      return card.isExisting()
    },
    { timeout: 15_000, timeoutMsg: `part index ${index} never rendered` },
  )
}

/** aria-checked state of the part card at 0-based `index`. */
async function partChecked(index: number): Promise<boolean> {
  return browser.execute((i: number) => {
    const box = document.querySelector(
      `[data-part-index="${i}"] [data-slot="checkbox"]`,
    )
    return box?.getAttribute('aria-checked') === 'true'
  }, index)
}

describe('local real app: virtualized parts list', () => {
  before(async () => {
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
  })

  it('renders all parts in one virtualized list without a pager or page toggle', async () => {
    await loadRealVideo(MULTIPART_VIDEO_URL)
    await waitForPart(0)

    expect(
      await browser.$$('[data-download-dock] [data-slot="pagination-link"]'),
      'pager links',
    ).to.have.lengthOf(0)
    expect(
      await (
        await browser.$('[data-testid="page-select-toggle"]')
      ).isExisting(),
      'page-scoped select toggle',
    ).to.be.false

    const indices = await visibleCardIndices()
    expect(indices.length, 'mounted cards').to.be.greaterThan(0)
    expect(indices.length, 'virtualized subset of 41 parts').to.be.lessThan(41)
    const states = await visibleCardStates()
    expect(states.length, 'checkbox states').to.equal(indices.length)
    expect(states.every(Boolean), 'every part is selected by default').to.be
      .true

    await scrollPartListTo('bottom')
    await waitForPart(40)
    await saveScreenshot('local', 'parts-list-virtualized')
  })

  it('deep-links to a part with ?p= and reveals it below the sticky bars', async () => {
    // Part 20 sits mid-list, so the scroll is not clamped at the content
    // end and the sticky-header offset is what puts it in view.
    const index = 19
    // Start from the top so the reveal comes from the deep link, not a
    // previous test's scroll position.
    await scrollPartListTo('top')
    await loadRealVideo(`${MULTIPART_VIDEO_URL}?p=${index + 1}`)
    await waitForPart(index)

    await browser.waitUntil(
      async () => {
        const geometry = await partGeometry(index)
        return (
          geometry !== null &&
          geometry.top >= geometry.stickyBottom &&
          geometry.bottom <= geometry.viewportHeight
        )
      },
      {
        timeout: 15_000,
        timeoutMsg: `part ${index + 1} never settled below the sticky bars`,
      },
    )

    expect(
      await partChecked(index),
      `?p=${index + 1} selects part ${index + 1}`,
    ).to.be.true

    const toggle = await browser.$(
      `[data-part-index="${index}"] button[aria-expanded]`,
    )
    await toggle.waitForExist({ timeout: 10_000 })
    await toggle.click()
    await browser.waitUntil(
      async () => (await toggle.getAttribute('aria-expanded')) === 'true',
      { timeout: 15_000, timeoutMsg: 'part options never opened' },
    )
    expect(
      await (await browser.$(`[data-part-index="${index}"]`)).isExisting(),
      'card survives the accordion height change',
    ).to.be.true
    await saveScreenshot('local', 'parts-list-deeplink')
  })

  it('toggles the whole-video selection with the platform select-all chord', async () => {
    await loadRealVideo(MULTIPART_VIDEO_URL)
    await scrollPartListTo('top')
    await waitForPart(0)

    // Every part starts selected, so the first chord clears them all…
    await pressSelectAllChord()
    await scrollPartListTo('bottom')
    await waitForPart(40)
    await browser.waitUntil(async () => !(await partChecked(40)), {
      timeout: 15_000,
      timeoutMsg: 'deselect-all did not clear the last part',
    })

    // …and the second chord selects every part again.
    await pressSelectAllChord()
    await browser.waitUntil(async () => partChecked(40), {
      timeout: 15_000,
      timeoutMsg: 'select-all did not reach the last part',
    })
    await saveScreenshot('local', 'parts-list-select-all')
  })

  it('asks before downloading 50 or more parts', async () => {
    await loadRealVideo(LARGE_VIDEO_URL)
    await waitForPart(0)

    const button = await browser.$(S.DOWNLOAD_DOCK_BUTTON)
    await button.waitForClickable({ timeout: 10_000 })
    await button.click()

    const dialog = await browser.$(S.BATCH_CONFIRM)
    await dialog.waitForExist({ timeout: 10_000 })
    expect(
      await (await browser.$(S.QUEUE_BOTTOM_BAR)).isExisting(),
      'nothing is queued before confirming',
    ).to.be.false
    await saveScreenshot('local', 'parts-list-confirm')

    await (await browser.$(S.BATCH_CONFIRM_CANCEL)).click()
    await browser.waitUntil(async () => !(await dialog.isExisting()), {
      timeout: 10_000,
      timeoutMsg: 'confirmation dialog never closed',
    })
    expect(
      await (await browser.$(S.QUEUE_BOTTOM_BAR)).isExisting(),
      'cancelling queues nothing',
    ).to.be.false
  })

  it('keeps a batch dropdown closed when Ctrl+Enter queues the selection', async () => {
    await loadRealVideo(LARGE_VIDEO_URL)
    await waitForPart(0)

    const trigger = await browser.$('[data-testid="batch-quality-trigger"]')
    await trigger.waitForDisplayed({ timeout: 10_000 })
    await browser.execute(() => {
      ;(
        document.querySelector(
          '[data-testid="batch-quality-trigger"]',
        ) as HTMLElement | null
      )?.focus()
    })
    expect(
      await browser.execute(
        () => document.activeElement?.getAttribute('data-testid') ?? null,
      ),
      'trigger received focus',
    ).to.equal('batch-quality-trigger')
    // Why: WebKit WebDriver drops the Ctrl modifier from browser.keys, so the
    // chord must be dispatched synthetically (.claude/skills/local-e2e/SKILL.md)
    await browser.execute(() => {
      const el = document.activeElement
      if (!(el instanceof HTMLElement)) return
      el.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      )
    })

    const dialog = await browser.$(S.BATCH_CONFIRM)
    await dialog.waitForExist({ timeout: 10_000 })
    expect(
      await (await browser.$('[role="menu"]')).isExisting(),
      'dropdown opened on Ctrl+Enter',
    ).to.be.false
    expect(
      await trigger.getAttribute('data-state'),
      'dropdown stays closed under the download shortcut',
    ).to.equal('closed')

    await (await browser.$(S.BATCH_CONFIRM_CANCEL)).click()
    await browser.waitUntil(async () => !(await dialog.isExisting()), {
      timeout: 10_000,
      timeoutMsg: 'confirmation dialog never closed',
    })
  })

  it('keeps the dock on the sidebar toggle line with a one-line CTA', async () => {
    await loadRealVideo(MULTIPART_VIDEO_URL)
    await waitForPart(0)

    const geo = await browser.execute(
      (sel: { cta: string; queue: string; toggle: string }) => {
        const box = (el: Element | null) => {
          if (!(el instanceof HTMLElement)) {
            throw new Error('dock geometry: element not rendered')
          }
          const r = el.getBoundingClientRect()
          return { height: r.height, center: r.top + r.height / 2 }
        }
        const queue = document.querySelector(sel.queue)
        return {
          dock: box(document.querySelector('[data-download-dock]')),
          cta: box(document.querySelector(sel.cta)),
          toggle: box(document.querySelector(sel.toggle)),
          queueHeight: queue?.getBoundingClientRect().height ?? 0,
        }
      },
      {
        cta: S.DOWNLOAD_DOCK_BUTTON,
        queue: S.QUEUE_BOTTOM_BAR,
        toggle: '[data-testid="nav-sidebar-toggle"]',
      },
    )

    expect(
      Math.abs(geo.cta.height - geo.toggle.height),
      'CTA height vs sidebar toggle',
    ).to.be.lessThan(1)
    expect(
      Math.abs(geo.dock.center - (geo.toggle.center - geo.queueHeight)),
      'dock center vs sidebar toggle line',
    ).to.be.lessThan(1)
    expect(
      geo.dock.height,
      'dock is no longer as tall as the old h-16 band',
    ).to.be.lessThan(geo.toggle.height * 2 - 2)
  })
})
