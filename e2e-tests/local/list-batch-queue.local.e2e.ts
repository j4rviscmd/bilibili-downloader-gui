/**
 * LOCAL-REAL E2E: multi-select batch queueing on the three list pages —
 * favorites, download history, and watch history — against the LIVE
 * Bilibili API/cookies. Selects rows, adds them to the download queue in
 * list order, checks the /downloads rows, then cancels and clears.
 *
 * Preconditions (suite convention, see wdio.local.conf.ts): Firefox logged
 * in to bilibili, no other app instance or dev server running, at least 2
 * valid favorites, at least 2 watch-history entries, and at least 1
 * download-history entry.
 *
 * Structural selectors only (testids): the run shares the developer's real
 * settings.json, so the UI may render in any language. Visited pages stay
 * mounted (hidden with display:none), so every query keeps only laid-out
 * elements.
 */

import { expect } from 'chai'

import {
  clickVisible,
  dismissThemeOnboardingIfPresent,
  pressSelectAllChord,
  saveScreenshot,
  setupDownloadEnv,
  tauriInvoke,
  teardownDownloadEnv,
  waitForMainUI,
  type DownloadEnv,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

/** Count of laid-out (not display:none) elements matching `selector`. */
async function visibleCount(selector: string): Promise<number> {
  return browser.execute(
    (sel) =>
      Array.from(document.querySelectorAll(sel)).filter(
        (el) => el.getClientRects().length > 0,
      ).length,
    selector,
  )
}

// Why: the enabled check and click share one browser.execute — with two
// round trips the button can turn disabled between them once rows settle on
// their own (cancel-all: disabled={!summary.hasActive || summary.isMerging};
// clear-finished: disabled={!hasSettled}; src/pages/downloads/index.tsx)
async function clickIfEnabled(selector: string): Promise<void> {
  await browser.execute((sel) => {
    const el = Array.from(document.querySelectorAll(sel)).find(
      (node) => node.getClientRects().length > 0,
    )
    if (el instanceof HTMLButtonElement && !el.disabled) el.click()
  }, selector)
}

// Why: one poll checks the goal state and clicks only while the affordance
// is enabled — a "wait for enabled, then click" order times out when rows
// settle on their own and disable the button first (extends #1111/#1113)
async function clickUntil(
  done: () => Promise<boolean>,
  selector: string,
  timeout: number,
  message: string,
): Promise<void> {
  await browser.waitUntil(
    async () => {
      if (await done()) return true
      await clickIfEnabled(selector)
      return false
    },
    { timeout, timeoutMsg: message },
  )
}

/**
 * Ticks the first `count` unchecked, visible row checkboxes and returns
 * the bvid of every picked row (read from the row's video link).
 */
async function selectFirstRows(count: number): Promise<string[]> {
  return browser.execute(
    (sel, n) => {
      const boxes = Array.from(document.querySelectorAll(sel)).filter(
        (el) =>
          el.getClientRects().length > 0 &&
          el.getAttribute('aria-checked') !== 'true',
      )
      if (boxes.length < n) {
        throw new Error(
          `precondition: only ${boxes.length} selectable rows, need ${n}`,
        )
      }
      const picked: string[] = []
      for (const box of boxes) {
        if (picked.length === n) break
        const link = box.parentElement!.querySelector(
          'a[href*="/video/"]',
        ) as HTMLAnchorElement | null
        const bvid = link?.href.match(/BV[0-9A-Za-z]{10}/)?.[0] ?? ''
        if (!bvid || picked.includes(bvid)) continue
        picked.push(bvid)
        ;(box as HTMLElement).click()
      }
      if (picked.length < n) {
        throw new Error(
          `precondition: only ${picked.length} distinct selectable videos, need ${n}`,
        )
      }
      return picked
    },
    S.BATCH_SELECT,
    count,
  )
}

/** Visible /downloads part rows as `{ videoId, status }` in rendered order. */
async function queueRows(
  only?: string[],
): Promise<{ videoId: string; status: string }[]> {
  return browser.execute(
    (sel, want) =>
      Array.from(document.querySelectorAll(sel))
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => ({
          videoId: el.getAttribute('data-video-id') ?? '',
          status:
            el.querySelector('[data-status]')?.getAttribute('data-status') ??
            '',
        }))
        .filter((row) => !want || want.includes(row.videoId)),
    S.QUEUE_PART_ROW,
    only,
  )
}

const SETTLED = ['done', 'cancelled', 'error']

async function pickedSettled(only: string[]): Promise<boolean> {
  const settled = await queueRows(only)
  return (
    settled.length === only.length &&
    settled.every((r) => SETTLED.includes(r.status))
  )
}

/**
 * Opens the list page, selects `count` rows, adds them to the queue and
 * verifies the /downloads rows land in list order; then cancels and clears.
 */
async function addRowsAndExpectQueueOrder(
  navSelector: string,
  count: number,
  shot: string,
): Promise<void> {
  await clickVisible(navSelector)
  await browser.waitUntil(
    async () => (await visibleCount(S.BATCH_SELECT)) > 0,
    {
      timeout: 30_000,
      timeoutMsg: `no selectable rows on ${navSelector}`,
    },
  )

  const picked = await selectFirstRows(count)
  await browser.waitUntil(async () => (await visibleCount(S.BATCH_BAR)) === 1, {
    timeout: 10_000,
    timeoutMsg: 'batch bar never appeared',
  })
  // Why: this suite drives the real app on the host OS, so the hint comes
  // from the app's live platform() — the expectation follows process.platform
  // instead of a hardcoded modifier.
  const hint = await browser.execute((sel) => {
    const el = Array.from(document.querySelectorAll(sel)).find(
      (node) => node.getClientRects().length > 0,
    )
    return el?.textContent ?? ''
  }, S.BATCH_SELECT_ALL)
  expect(hint).to.contain(process.platform === 'darwin' ? '⌘' : 'Ctrl')
  await saveScreenshot('list-batch-queue', shot)

  await clickVisible(S.BATCH_ADD)
  await browser.waitUntil(async () => (await visibleCount(S.BATCH_BAR)) === 0, {
    timeout: 10_000,
    timeoutMsg: 'selection was not cleared after adding',
  })

  await clickVisible('[data-testid="nav-downloads"]')
  await browser.waitUntil(
    async () => {
      const rows = await queueRows(picked)
      return picked.every((id) => rows.some((r) => r.videoId === id))
    },
    { timeout: 20_000, timeoutMsg: 'added rows never appeared on /downloads' },
  )
  // /downloads groups rows by state (downloading → queued → finished), so
  // only the still-unfinished rows prove the drain (list) order: a row
  // that already finished sits in the finished section.
  const rows = await queueRows(picked)
  const unfinished = rows
    .filter((r) => !SETTLED.includes(r.status))
    .map((r) => r.videoId)
  expect(unfinished).to.deep.equal(
    picked.filter((id) => unfinished.includes(id)),
  )
  await saveScreenshot('list-batch-queue', `${shot}-queue`)

  if (unfinished.length > 0) {
    await clickUntil(
      () => pickedSettled(picked),
      S.QUEUE_CANCEL_ALL,
      180_000,
      'picked rows never settled after cancel-all',
    )
  }
  await clickVisible(S.QUEUE_CLEAR_FINISHED)
}

async function queueIdle(): Promise<boolean> {
  return (
    (await visibleCount(`${S.QUEUE_BOTTOM_BAR} [data-slot="avatar"]`)) === 0
  )
}

async function cleanupQueue(): Promise<void> {
  await clickVisible('[data-testid="nav-downloads"]')
  await clickUntil(
    queueIdle,
    S.QUEUE_CANCEL_ALL,
    120_000,
    'queue never went idle after test cleanup',
  )
  await clickUntil(
    async () => (await visibleCount(S.QUEUE_BOTTOM_BAR)) === 0,
    S.QUEUE_CLEAR_FINISHED,
    30_000,
    'clear-finished never became enabled',
  )
  // Why: the bottom bar collapses via AnimatedSection's 350ms spring
  // (src/shared/animate-ui/effects/animated-section.tsx), lingering in
  // layout ~350-400ms after the click; the large-queue spec below asserts
  // the bar is absent once its confirm dialog appears.
  await browser.waitUntil(
    async () => (await visibleCount(S.QUEUE_BOTTOM_BAR)) === 0,
    {
      timeout: 10_000,
      timeoutMsg: 'queue bottom bar never collapsed after cleanup',
    },
  )
}

describe('local real API: list-page batch queueing', () => {
  let env: DownloadEnv

  before(async () => {
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
    env = await setupDownloadEnv()
  })

  afterEach(async () => {
    await cleanupQueue()
  })

  after(async () => {
    await teardownDownloadEnv(env)
  })

  it('queues selected favorites in list order', async () => {
    await addRowsAndExpectQueueOrder(S.NAV_FAVORITE, 2, 'favorites')
  })

  it('toggles every selectable row with the platform select-all chord', async () => {
    await clickVisible(S.NAV_FAVORITE)
    await browser.waitUntil(
      async () => (await visibleCount(S.BATCH_SELECT)) > 0,
      { timeout: 30_000, timeoutMsg: 'no selectable favorite rows' },
    )

    await pressSelectAllChord()
    await browser.waitUntil(
      async () => (await visibleCount(S.BATCH_BAR)) === 1,
      { timeout: 10_000, timeoutMsg: 'select-all never opened the batch bar' },
    )
    const allChecked = await browser.execute(
      (sel) =>
        Array.from(document.querySelectorAll(sel))
          .filter((el) => el.getClientRects().length > 0)
          .every((el) => el.getAttribute('aria-checked') === 'true'),
      S.BATCH_SELECT,
    )
    expect(allChecked).to.equal(true)
    await saveScreenshot('list-batch-queue', 'favorites-select-all-shortcut')

    await pressSelectAllChord()
    await browser.waitUntil(
      async () => (await visibleCount(S.BATCH_BAR)) === 0,
      { timeout: 10_000, timeoutMsg: 'select-all never cleared the selection' },
    )
  })

  it('queues a selected download-history entry', async () => {
    await addRowsAndExpectQueueOrder(S.NAV_DOWNLOAD_HISTORY, 1, 'history')
  })

  it('queues selected watch-history entries in list order', async () => {
    await addRowsAndExpectQueueOrder(S.NAV_WATCH_HISTORY, 2, 'watch-history')
  })

  // Meaningful only when the download history holds at least 50 rows: the
  // confirmation and the virtualized queued section both start above that.
  it('asks before a large batch and virtualizes the long queued section', async () => {
    await clickVisible(S.NAV_DOWNLOAD_HISTORY)
    await browser.waitUntil(
      async () => (await visibleCount(S.BATCH_SELECT)) > 0,
      { timeout: 30_000, timeoutMsg: 'no selectable download-history rows' },
    )
    const selectable = (
      await tauriInvoke<Array<{ bvid?: string | null }>>('get_history')
    ).filter((entry) => entry.bvid).length
    if (selectable < 50) {
      console.log(`skipped: only ${selectable} download-history rows`)
      return
    }

    await selectFirstRows(1)
    await clickVisible(S.BATCH_SELECT_ALL)
    await clickVisible(S.BATCH_ADD)
    await browser.waitUntil(
      async () => (await visibleCount(S.BATCH_CONFIRM)) === 1,
      { timeout: 10_000, timeoutMsg: 'confirmation dialog never appeared' },
    )
    expect(await visibleCount(S.QUEUE_BOTTOM_BAR)).to.equal(0)

    await clickVisible(S.BATCH_CONFIRM_ADD)
    await browser.waitUntil(
      async () => (await visibleCount(S.BATCH_CONFIRM)) === 0,
      { timeout: 10_000, timeoutMsg: 'confirmation dialog never closed' },
    )
    await clickVisible('[data-testid="nav-downloads"]')
    await browser.waitUntil(
      async () => (await visibleCount(S.QUEUE_SECTION_SCROLL)) >= 1,
      { timeout: 20_000, timeoutMsg: 'long queued section is not virtualized' },
    )
    const rendered = await visibleCount(S.QUEUE_PART_ROW)
    expect(rendered).to.be.above(0)
    expect(rendered).to.be.below(selectable)
    await saveScreenshot('list-batch-queue', 'history-large-queue')

    await clickUntil(
      queueIdle,
      S.QUEUE_CANCEL_ALL,
      120_000,
      'queue never went idle after cancel-all',
    )
    await clickVisible(S.QUEUE_CLEAR_FINISHED)
  })
})
