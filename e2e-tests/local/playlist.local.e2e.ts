/**
 * LOCAL-REAL E2E: the playlist screen (/playlist, issue #1065) against the
 * LIVE Bilibili API/cookies. Covers the URL-page handoff and URL-bar link
 * forms, collection and series loading, the every-video default
 * selection (whole videos with unknown parts on series), per-part and
 * whole-video selection, select-all (button + keyboard chord), batch
 * settings (subfolder, quality, audio, subtitle, output-folder override via
 * an IPC-stubbed native dialog), the bottom download dock, adding to the
 * queue (plain, duplicate skip, multi-part grouping), the >=50 confirmation
 * dialog on a large collection, the video <-> playlist navigation paths, the
 * retry of a failed load by resubmitting the same link, and uploader upload
 * lists (space links: load, queue, link forms, favorites hand-off,
 * scroll-paged next page).
 *
 * Preconditions (suite convention, see wdio.local.conf.ts): Firefox logged
 * in to bilibili, no other app instance or dev server running.
 *
 * All samples are official bilibili accounts' UGC collections/series — the
 * documentary account's collection videos redirect to PGC bangumi
 * episodes which this app routes to the bangumi fetch path, so they cannot
 * load a video or fetch parts. Counts were captured 2026-12-27; update the
 * constants if an account edits them:
 * - collection 「Live热知识」 (season 7858093, mid 9617619 哔哩哔哩直播):
 *   4 single-part videos; every video carries its part via ugc_season
 *   (first BV1DgDpBrEZY, another member BV1rTo4BQE3G).
 * - collection 「好谷当吃」 (season 9176447, mid 174501086 哔哩哔哩会员购):
 *   4 single-part videos of 15–41 s (first BV1sghX6NExw), short enough for
 *   one real download to finish inside the titled folder.
 * - collection 「提瓦特日记」 (season 830369, mid 9617619): its id also
 *   names an unrelated series of another uploader, so both the auto-detect
 *   link and the /list/<bvid>?sid= form must resolve to the collection
 *   (first BV1g84y1v7r1).
 * - collection 「2026哔哩哔哩拜年纪」 (season 7351694, mid 1868902080
 *   哔哩哔哩拜年纪): 70 single-part videos across 5 ugc_season sections
 *   (>= 50, for the confirmation dialog).
 * - series 「漫画推荐」 (3946551, mid 326499679 哔哩哔哩漫画): 8 single-part
 *   videos whose parts are unknown until expanded/selected/select-all
 *   (lazy fetch).
 * - series 「直播回放」 (4509871, mid 7584632 哔哩哔哩纪录片): only the
 *   12-part video BV19dxo6HESg is touched — another entry is currently
 *   404, so whole-series selection is never exercised on this sample.
 * - uploader upload list of mid 1868902080 哔哩哔哩拜年纪: 90 uploads,
 *   newest first, parts unknown until expanded/selected (lazy fetch like
 *   series).
 * - uploader upload list of mid 326499679 哔哩哔哩漫画: 1798 uploads
 *   (captured 2026-12-31; navnum video, excludes deleted videos); first
 *   page 100, the next page loads on scroll.
 *
 * Structural selectors only (testids): the run shares the developer's real
 * settings.json, so the UI may render in any language. Visited pages stay
 * mounted (hidden with display:none), so every query keeps only laid-out
 * elements.
 */

import fs from 'node:fs'
import path from 'node:path'

import { expect } from 'chai'

import {
  clickVisible,
  dismissThemeOnboardingIfPresent,
  pressSelectAllChord,
  saveScreenshot,
  setupDownloadEnv,
  teardownDownloadEnv,
  waitForMainUI,
  type DownloadEnv,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

const COLLECTION_SMALL = {
  mid: 9617619,
  id: 7858093,
  title: 'Live热知识',
  ownerName: '哔哩哔哩直播',
  total: 4,
  firstBvid: 'BV1DgDpBrEZY',
  url: 'https://space.bilibili.com/9617619/lists?sid=7858093',
}
const COLLECTION_BIG = {
  mid: 1868902080,
  id: 7351694,
  title: '2026哔哩哔哩拜年纪',
  total: 70,
  firstBvid: 'BV1uEzEBhETZ',
  url: 'https://space.bilibili.com/1868902080/channel/collectiondetail?sid=7351694',
}
const COLLECTION_SHORT = {
  mid: 174501086,
  id: 9176447,
  title: '好谷当吃',
  firstBvid: 'BV1sghX6NExw',
  url: 'https://space.bilibili.com/174501086/lists?sid=9176447',
}
const SEASON_COLLIDING = {
  mid: 9617619,
  id: 830369,
  firstBvid: 'BV1g84y1v7r1',
  url: 'https://space.bilibili.com/9617619/lists?sid=830369',
}
const SERIES_LAZY = {
  mid: 326499679,
  id: 3946551,
  total: 8,
  firstBvid: 'BV1PZ421m7WH',
  url: 'https://space.bilibili.com/326499679/lists?sid=3946551',
}
const SERIES_MULTI = {
  id: 4509871,
  bvid: 'BV19dxo6HESg',
  parts: 12,
  url: 'https://space.bilibili.com/7584632/channel/seriesdetail?sid=4509871',
}
const UPLOADER_SMALL = {
  mid: 1868902080,
  ownerName: '哔哩哔哩拜年纪',
  total: 90,
  firstBvid: 'BV1KHUKzAENh',
  url: 'https://space.bilibili.com/1868902080/video',
}
const UPLOADER_LARGE = {
  mid: 326499679,
  ownerName: '哔哩哔哩漫画',
  total: 1798,
  firstBvid: 'BV1gQSYznENu',
  url: 'https://space.bilibili.com/326499679/video',
}
const MEMBER_BVID = 'BV1rTo4BQE3G'
const MEMBER_VIDEO_URL = `https://www.bilibili.com/video/${MEMBER_BVID}`
const COLLAPSED_PARTS = 8

const listsPathUrl = (mid: number, id: number) =>
  `https://space.bilibili.com/${mid}/lists/${id}`
const typedSeriesUrl = (mid: number, id: number) =>
  `https://space.bilibili.com/${mid}/lists?sid=${id}&type=series`
const collectionDetailUrl = (mid: number, id: number) =>
  `https://space.bilibili.com/${mid}/channel/collectiondetail?sid=${id}`
const seriesDetailUrl = (mid: number, id: number) =>
  `https://space.bilibili.com/${mid}/channel/seriesdetail?sid=${id}`

const rowSel = (bvid: string) => `${S.PLAYLIST_VIDEO}[data-video-id="${bvid}"]`
const rowCheckbox = (bvid: string) =>
  `${rowSel(bvid)} [data-testid="batch-select"]`
const rowBadge = (bvid: string, knownParts: boolean) =>
  `${rowSel(bvid)} ${knownParts ? S.PLAYLIST_TOGGLE_PARTS : S.PLAYLIST_FETCH_PARTS}`
const rowPart = (bvid: string) => `${rowSel(bvid)} ${S.PLAYLIST_PART}`
const rowShowMore = (bvid: string) =>
  `${rowSel(bvid)} ${S.PLAYLIST_SHOW_MORE_PARTS}`
const playlistAlert = `${S.PLAYLIST_VIEW} [role="alert"]`
const playlistRowSelect = `${S.PLAYLIST_VIDEO} [data-testid="batch-select"]`
const downloadsNav = '[data-testid="nav-downloads"]'

type FetchWindow = {
  __e2ePlaylistFetch?: typeof fetch
  __playlistFetches: number
  __playlistFetchCommands?: string[]
}

async function visibleCount(selector: string): Promise<number> {
  return browser.execute(
    (sel) =>
      Array.from(document.querySelectorAll(sel)).filter(
        (el) => el.getClientRects().length > 0,
      ).length,
    selector,
  )
}

async function visibleText(selector: string): Promise<string> {
  return browser.execute((sel) => {
    const el = Array.from(document.querySelectorAll(sel)).find(
      (node) => node.getClientRects().length > 0,
    )
    return el?.textContent ?? ''
  }, selector)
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

async function addButtonEnabled(): Promise<boolean> {
  return browser.execute((sel) => {
    const add = Array.from(document.querySelectorAll(sel)).find(
      (el) => el.getClientRects().length > 0,
    )
    return add instanceof HTMLButtonElement && !add.disabled
  }, S.BATCH_ADD)
}

async function waitVisible(
  selector: string,
  timeout = 30_000,
  message = `no visible ${selector}`,
): Promise<void> {
  await browser.waitUntil(async () => (await visibleCount(selector)) > 0, {
    timeout,
    timeoutMsg: message,
  })
}

async function waitHidden(
  selector: string,
  timeout = 30_000,
  message = `${selector} stayed visible`,
): Promise<void> {
  await browser.waitUntil(async () => (await visibleCount(selector)) === 0, {
    timeout,
    timeoutMsg: message,
  })
}

async function pollUntil(
  condition: () => Promise<boolean>,
  timeoutMs: number,
  message: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await condition()) return
    await browser.pause(100)
  }
  throw new Error(message)
}

async function submitSearchUrl(url: string): Promise<void> {
  const field = await browser.$(S.VIDEO_URL_INPUT)
  await field.waitForExist({ timeout: 10_000 })
  await field.click()
  await field.setValue('')
  await field.setValue(url)
  await browser.execute(() => {
    const el = document.activeElement
    if (el instanceof HTMLElement) el.blur()
  })
}

async function holdPlaylistFetches(ms: number): Promise<void> {
  await browser.execute((holdMs: number) => {
    const w = window as unknown as FetchWindow
    w.__playlistFetches = 0
    w.__playlistFetchCommands = []
    const wrappedFetch = (w.__e2ePlaylistFetch = window.fetch)
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input)
      const isPlaylistFetch =
        (url.protocol === 'ipc:' || url.hostname === 'ipc.localhost') &&
        ['fetch_playlist', 'fetch_space_page'].includes(
          decodeURIComponent(url.pathname.slice(1)),
        )
      if (isPlaylistFetch) {
        w.__playlistFetches += 1
        w.__playlistFetchCommands?.push(
          decodeURIComponent(url.pathname.slice(1)),
        )
        await new Promise((resolve) => setTimeout(resolve, holdMs))
      }
      return wrappedFetch.call(window, input, init)
    }
  }, ms)
}

async function releasePlaylistFetches(): Promise<void> {
  await browser.execute(() => {
    const w = window as unknown as FetchWindow
    if (w.__e2ePlaylistFetch) window.fetch = w.__e2ePlaylistFetch
    delete w.__e2ePlaylistFetch
  })
}

async function submitPlaylistUrl(url: string): Promise<void> {
  const field = await browser.$(S.PLAYLIST_URL_INPUT)
  await field.waitForExist({ timeout: 10_000 })
  await field.click()
  await field.setValue('')
  await field.setValue(url)
  await clickVisible(S.PLAYLIST_URL_SUBMIT)
}

async function switchPlaylist(url: string, ready: string): Promise<void> {
  await submitPlaylistUrl(url)
  await browser.pause(300)
  await waitVisible(ready, 30_000, `${ready} never appeared for ${url}`)
}

let urlPageOpens = 0

async function openPlaylistFromUrlPage(
  url: string,
  ready: string,
): Promise<void> {
  urlPageOpens += 1
  const uniqueUrl = `${url}${url.includes('?') ? '&' : '?'}e2e=${urlPageOpens}`
  await clickVisible(S.NAV_SEARCH)
  await waitVisible(S.VIDEO_URL_INPUT)
  await submitSearchUrl(uniqueUrl)
  await waitVisible(ready, 30_000, `playlist never showed ${ready}`)
  await waitVisible(S.PLAYLIST_VIDEO, 10_000)
}

async function barCounts(): Promise<{ videos: number; files: number } | null> {
  return browser.execute((sel) => {
    const bar = Array.from(document.querySelectorAll(sel)).find(
      (el) => el.getClientRects().length > 0,
    )
    if (!bar) return null
    const nums = (bar.textContent ?? '').match(/\d+/g)
    if (!nums || nums.length < 2) return null
    return { videos: Number(nums[0]), files: Number(nums[1]) }
  }, S.BATCH_BAR)
}

async function waitForBar(
  videos: number,
  files: number,
  timeout = 30_000,
): Promise<void> {
  await browser.waitUntil(
    async () => {
      const counts = await barCounts()
      return (
        counts !== null && counts.videos === videos && counts.files === files
      )
    },
    {
      timeout,
      timeoutMsg: `selection bar never reached ${videos} videos / ${files} files`,
    },
  )
}

async function waitBarGone(): Promise<void> {
  await waitHidden(S.BATCH_BAR, 15_000, 'selection bar never cleared')
}

async function clearPlaylistSelection(): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if ((await barCounts()) === null) return
    await clickVisible(S.BATCH_SELECT_ALL)
    await browser.pause(300)
  }
  if ((await barCounts()) !== null) {
    throw new Error('precondition: selection could not be cleared')
  }
}

async function checkboxState(bvid: string): Promise<string | null> {
  return browser.execute((sel) => {
    const el = Array.from(document.querySelectorAll(sel)).find(
      (node) => node.getClientRects().length > 0,
    )
    return el?.getAttribute('aria-checked') ?? null
  }, rowCheckbox(bvid))
}

async function clickRowCheckbox(bvid: string): Promise<void> {
  await clickVisible(rowCheckbox(bvid))
}

async function visibleRowBvids(): Promise<string[]> {
  return browser.execute(
    (rowSelector) =>
      Array.from(document.querySelectorAll(rowSelector))
        .filter((el) => el.getClientRects().length > 0)
        .map((row) => row.getAttribute('data-video-id') ?? ''),
    S.PLAYLIST_VIDEO,
  )
}

async function scrollListTo(top: number): Promise<void> {
  await browser.execute(
    (view: string, target: number) => {
      const scroller = document.querySelector<HTMLElement>(
        `${view} > .overflow-y-auto`,
      )
      if (scroller) scroller.scrollTop = target
    },
    S.PLAYLIST_VIEW,
    top,
  )
  await browser.pause(300)
}

async function pressDownloadChord(): Promise<void> {
  await browser.execute(() => {
    const el = document.activeElement
    if (el instanceof HTMLElement) el.blur()
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
  })
}

function titledFolder(outputDir: string, title: string): string | null {
  if (!fs.existsSync(outputDir)) return null
  const folder = fs
    .readdirSync(outputDir, { withFileTypes: true })
    .find((entry) => entry.isDirectory() && entry.name.includes(title))
  return folder ? path.join(outputDir, folder.name) : null
}

function countMp4(dir: string | null): number {
  return dir
    ? fs.readdirSync(dir).filter((file) => file.endsWith('.mp4')).length
    : 0
}

async function clickPartIndex(bvid: string, index: number): Promise<void> {
  const ok = await browser.execute(
    (sel, i) => {
      const parts = Array.from(document.querySelectorAll(sel)).filter(
        (el) => el.getClientRects().length > 0,
      )
      const el = parts[i] as HTMLElement | undefined
      if (!el) return false
      el.click()
      return true
    },
    rowPart(bvid),
    index,
  )
  if (!ok) throw new Error(`part ${index} not visible for ${bvid}`)
}

async function openMenu(triggerSelector: string): Promise<WebdriverIO.Element> {
  const findMenu = async (): Promise<WebdriverIO.Element | null> => {
    const menu = await browser.$('[role="menu"]')
    return (await menu.isExisting()) ? menu : null
  }
  await browser.waitUntil(
    async () => {
      if (await findMenu()) return true
      const trigger = await browser.$(triggerSelector)
      await trigger.waitForExist({ timeout: 10_000 })
      await browser.execute((el: Element) => {
        el.dispatchEvent(
          new PointerEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            button: 0,
            pointerType: 'mouse',
            isPrimary: true,
          }),
        )
      }, trigger)
      await browser.pause(250)
      if (await findMenu()) return true
      await trigger.click()
      await browser.keys('ArrowDown')
      await browser.pause(400)
      return (await findMenu()) !== null
    },
    { timeout: 15_000, timeoutMsg: `menu for ${triggerSelector} never opened` },
  )
  return browser.$('[role="menu"]')
}

async function pickMenuItem(
  menu: WebdriverIO.Element,
  label: string,
): Promise<void> {
  await (await menu.$(`span=${label}`)).click()
}

async function waitMenuClosed(): Promise<void> {
  await browser.waitUntil(
    async () => !(await browser.$('[role="menu"]').isExisting()),
    { timeout: 10_000, timeoutMsg: 'dropdown menu never closed' },
  )
}

type DialogWindow = {
  __e2eRealFetch?: typeof fetch
}

async function stubFileDialog(openPath: string): Promise<void> {
  await browser.execute((openPath: string) => {
    const w = window as unknown as DialogWindow
    const realFetch = (w.__e2eRealFetch ??= window.fetch.bind(window))
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input)
      const isIpc = url.protocol === 'ipc:' || url.hostname === 'ipc.localhost'
      const command = decodeURIComponent(url.pathname.slice(1))
      if (isIpc && command === 'plugin:dialog|open') {
        return new Response(JSON.stringify(openPath), {
          headers: {
            'Tauri-Response': 'ok',
            'content-type': 'application/json',
          },
        })
      }
      return realFetch(input, init)
    }
  }, openPath)
}

async function queueRowIds(): Promise<string[]> {
  return browser.execute(
    (sel) =>
      Array.from(document.querySelectorAll(sel))
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => el.getAttribute('data-video-id') ?? ''),
    S.QUEUE_PART_ROW,
  )
}

async function gotoDownloads(): Promise<void> {
  await clickVisible(downloadsNav)
  await browser.waitUntil(
    async () => (await browser.getUrl()).includes('/downloads'),
    { timeout: 15_000, timeoutMsg: 'navigation to /downloads did not land' },
  )
  await browser.waitUntil(
    async () =>
      (await browser.execute(
        (sel) => document.querySelector(sel)?.getAttribute('aria-current'),
        downloadsNav,
      )) === 'page',
    { timeout: 10_000, timeoutMsg: 'downloads nav item never became active' },
  )
}

async function clearQueueOnDownloads(): Promise<void> {
  await gotoDownloads()
  const queueIdle = async () => {
    let active = 0
    for (const status of ['pending', 'running', 'cancelling']) {
      active += await visibleCount(S.QUEUE_ROW_BY_STATUS(status))
    }
    return active === 0
  }
  // Why: cancel-all is disabled={!summary.hasActive || summary.isMerging}
  // (src/pages/downloads/index.tsx), so it never enables when the rows
  // finish on their own; poll the idle state and click only while the
  // button is enabled.
  await browser.waitUntil(
    async () => {
      if (await queueIdle()) return true
      await clickIfEnabled(S.QUEUE_CANCEL_ALL)
      return false
    },
    { timeout: 180_000, timeoutMsg: 'queue never went idle' },
  )
  // Why: clear-finished is disabled={!hasSettled} from Redux queue state
  // (src/pages/downloads/index.tsx), while visible rows can be momentarily
  // absent right after cancel-all; a one-shot visible-row check could skip
  // the click, so poll for the bar to vanish and click only while the
  // state-derived button is enabled.
  await browser.waitUntil(
    async () => {
      if ((await visibleCount(S.QUEUE_BOTTOM_BAR)) === 0) return true
      await clickIfEnabled(S.QUEUE_CLEAR_FINISHED)
      return false
    },
    { timeout: 30_000, timeoutMsg: 'clear-finished never became enabled' },
  )
  await waitHidden(S.QUEUE_PART_ROW, 30_000, 'settled queue rows never cleared')
  // Why: the bottom bar collapses via AnimatedSection's 350ms spring
  // (src/shared/animate-ui/effects/animated-section.tsx), lingering in
  // layout ~350-400ms after clear-finished; wait for full unmount so the
  // next test never sees a mid-collapse bar.
  await browser.waitUntil(
    async () => (await visibleCount(S.QUEUE_BOTTOM_BAR)) === 0,
    {
      timeout: 10_000,
      timeoutMsg: 'queue bottom bar never collapsed after cleanup',
    },
  )
}

describe('local real API: playlist screen', () => {
  let env: DownloadEnv
  const batchTargetDirName = 'e2e-batch-target'
  let batchTargetDir: string

  before(async () => {
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
    env = await setupDownloadEnv()
    batchTargetDir = path.join(env.outputDir, batchTargetDirName)
    fs.mkdirSync(batchTargetDir, { recursive: true })
    await stubFileDialog(batchTargetDir)
  })

  // Why: cleanup errors must not be swallowed — a leaked queue fails the
  // next test with an unrelated message and the real cause goes unreported;
  // Mocha reports the hook failure and skips this spec's remaining tests
  afterEach(async () => {
    await clearQueueOnDownloads()
  })

  after(async () => {
    await teardownDownloadEnv(env)
  })

  it('hands a collection link from the URL page to the playlist screen', async () => {
    await clickVisible(S.NAV_SEARCH)
    await waitVisible(S.VIDEO_URL_INPUT)
    await submitSearchUrl(COLLECTION_SMALL.url)
    await waitVisible(
      rowBadge(COLLECTION_SMALL.firstBvid, true),
      30_000,
      'collection rows never appeared on /playlist',
    )
    await waitForBar(COLLECTION_SMALL.total, COLLECTION_SMALL.total)

    expect(await visibleCount(S.PLAYLIST_VIEW)).to.equal(1)
    expect(await visibleText(S.PLAYLIST_VIEW)).to.contain(
      COLLECTION_SMALL.ownerName,
    )
    await browser.waitUntil(
      async () =>
        (await browser.$(S.PLAYLIST_URL_INPUT).getValue()) ===
        COLLECTION_SMALL.url,
      { timeout: 10_000, timeoutMsg: 'playlist URL bar never showed the URL' },
    )
    expect(
      await browser.execute(
        (sel) =>
          Array.from(document.querySelectorAll(sel))
            .find((el) => el.getClientRects().length > 0)
            ?.getAttribute('aria-current') ?? '',
        S.NAV_SEARCH,
      ),
    ).to.equal('page')
    await saveScreenshot('playlist', 'collection-loaded')

    await clickVisible(S.NAV_SEARCH)
    await waitVisible(S.VIDEO_URL_INPUT)
    await browser.waitUntil(
      async () =>
        ((await browser.$(S.VIDEO_URL_INPUT).getValue()) ?? '') === '',
      { timeout: 10_000, timeoutMsg: 'URL field never reset to the store URL' },
    )
  })

  it('accepts the supported playlist link forms in the playlist URL bar', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )

    await switchPlaylist(
      listsPathUrl(COLLECTION_SMALL.mid, COLLECTION_SMALL.id),
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )
    expect(
      await visibleCount(rowBadge(COLLECTION_SMALL.firstBvid, false)),
    ).to.equal(0)

    await switchPlaylist(
      collectionDetailUrl(COLLECTION_SMALL.mid, COLLECTION_SMALL.id),
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )
    expect(
      await visibleCount(rowBadge(COLLECTION_SMALL.firstBvid, false)),
    ).to.equal(0)

    await switchPlaylist(
      SERIES_LAZY.url,
      rowBadge(SERIES_LAZY.firstBvid, false),
    )
    await switchPlaylist(
      typedSeriesUrl(SERIES_LAZY.mid, SERIES_LAZY.id),
      rowBadge(SERIES_LAZY.firstBvid, false),
    )
    await switchPlaylist(
      seriesDetailUrl(SERIES_LAZY.mid, SERIES_LAZY.id),
      rowBadge(SERIES_LAZY.firstBvid, false),
    )

    await switchPlaylist(
      SEASON_COLLIDING.url,
      rowBadge(SEASON_COLLIDING.firstBvid, true),
    )
    await switchPlaylist(
      `https://www.bilibili.com/list/${SEASON_COLLIDING.firstBvid}?sid=${SEASON_COLLIDING.id}`,
      rowBadge(SEASON_COLLIDING.firstBvid, true),
    )

    await switchPlaylist(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )
  })

  it('keeps the selection when another playlist fails to load', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )
    await waitForBar(COLLECTION_SMALL.total, COLLECTION_SMALL.total)
    await clearPlaylistSelection()
    await clickRowCheckbox(COLLECTION_SMALL.firstBvid)
    await waitForBar(1, 1)

    await submitPlaylistUrl(
      `https://space.bilibili.com/${COLLECTION_SMALL.mid}/channel/collectiondetail?sid=999999999`,
    )
    await waitVisible(
      playlistAlert,
      30_000,
      'failed playlist never showed its error',
    )
    await waitBarGone()

    await clickVisible(S.APPBAR_BACK)
    await waitForBar(1, 1)
    await waitVisible(
      rowBadge(COLLECTION_SMALL.firstBvid, true),
      15_000,
      'back did not return to the playlist',
    )

    await clearPlaylistSelection()
  })

  it('retries a failed load when the same link is submitted again', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )
    const missing = `https://space.bilibili.com/${COLLECTION_SMALL.mid}/channel/collectiondetail?sid=999999999`
    await submitPlaylistUrl(missing)
    await waitVisible(
      playlistAlert,
      30_000,
      'failed playlist never showed its error',
    )

    await holdPlaylistFetches(3_000)
    try {
      await submitPlaylistUrl(missing)
      await pollUntil(
        () =>
          browser.execute(
            () => (window as unknown as FetchWindow).__playlistFetches === 1,
          ),
        10_000,
        'resubmitting the same link never re-fetched the playlist',
      )
      await waitHidden(playlistAlert, 5_000, 'error stayed during the retry')
      await waitVisible(
        `${S.PLAYLIST_VIEW} [data-slot="skeleton"]`,
        5_000,
        'no loading placeholder during the retry',
      )
      await waitVisible(
        playlistAlert,
        30_000,
        'retry never reported the failed load again',
      )
    } finally {
      await releasePlaylistFetches()
    }
  })

  it('rejects unsupported URLs in the playlist URL bar without dropping the list', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )

    await submitPlaylistUrl(
      `https://space.bilibili.com/${COLLECTION_SMALL.mid}/favlist`,
    )
    await waitVisible(playlistAlert, 10_000, 'no inline error for a user space')
    expect(
      await visibleCount(rowBadge(COLLECTION_SMALL.firstBvid, true)),
    ).to.be.greaterThan(0)

    await submitPlaylistUrl('https://example.com/abc')
    await waitVisible(
      playlistAlert,
      10_000,
      'no inline error for a foreign domain',
    )
    expect(
      await visibleCount(rowBadge(COLLECTION_SMALL.firstBvid, true)),
    ).to.be.greaterThan(0)
    await saveScreenshot('playlist', 'invalid-url')

    const field = await browser.$(S.PLAYLIST_URL_INPUT)
    await field.click()
    await field.setValue('https://example.com/abcd')
    await waitHidden(
      playlistAlert,
      10_000,
      'inline error never cleared on edit',
    )
  })

  it('selects and clears single-part videos and expands a known part', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )
    await clearPlaylistSelection()
    await scrollListTo(150)
    const [rowA, rowB] = await visibleRowBvids()
    if (!rowA || !rowB) {
      throw new Error('precondition: fewer than two rendered rows')
    }
    await clickRowCheckbox(rowA)
    await waitForBar(1, 1)
    expect(await checkboxState(rowA)).to.equal('true')
    await clickRowCheckbox(rowB)
    await waitForBar(2, 2)
    await clickRowCheckbox(rowA)
    await waitForBar(1, 1)
    await clickRowCheckbox(rowB)
    await waitBarGone()

    await clickRowCheckbox(rowA)
    await waitForBar(1, 1)
    await clickVisible(S.BATCH_SELECT_ALL)
    await waitForBar(COLLECTION_SMALL.total, COLLECTION_SMALL.total)
    const allChecked = await browser.execute(
      (sel) =>
        Array.from(document.querySelectorAll(sel))
          .filter((el) => el.getClientRects().length > 0)
          .every(
            (el) =>
              el
                .querySelector('[data-testid="batch-select"]')
                ?.getAttribute('aria-checked') === 'true',
          ),
      S.PLAYLIST_VIDEO,
    )
    expect(allChecked).to.equal(true)
    await saveScreenshot('playlist', 'select-all')
    await clickVisible(S.BATCH_SELECT_ALL)
    await waitBarGone()
    await scrollListTo(0)

    await clickVisible(rowBadge(COLLECTION_SMALL.firstBvid, true))
    await waitVisible(
      rowPart(COLLECTION_SMALL.firstBvid),
      10_000,
      'known part row did not open',
    )
    expect(await visibleCount(rowPart(COLLECTION_SMALL.firstBvid))).to.equal(1)
    expect(
      await visibleCount(rowBadge(COLLECTION_SMALL.firstBvid, false)),
    ).to.equal(0)
    await clickVisible(rowBadge(COLLECTION_SMALL.firstBvid, true))
    await waitHidden(rowPart(COLLECTION_SMALL.firstBvid), 10_000)
  })

  it('toggles every row with the platform select-all chord', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )

    await clearPlaylistSelection()

    await pressSelectAllChord()
    await waitForBar(COLLECTION_SMALL.total, COLLECTION_SMALL.total)
    expect(await checkboxState(COLLECTION_SMALL.firstBvid)).to.equal('true')

    await pressSelectAllChord()
    await waitBarGone()

    await pressSelectAllChord()
    await waitForBar(COLLECTION_SMALL.total, COLLECTION_SMALL.total)
    await pressSelectAllChord()
    await waitBarGone()
  })

  it('selects whole series videos by default without fetching their parts', async () => {
    await openPlaylistFromUrlPage(
      SERIES_LAZY.url,
      rowBadge(SERIES_LAZY.firstBvid, false),
    )
    await waitForBar(SERIES_LAZY.total, SERIES_LAZY.total, 60_000)
    expect(await checkboxState(SERIES_LAZY.firstBvid)).to.equal('true')
    expect(await visibleCount(rowBadge(SERIES_LAZY.firstBvid, true))).to.equal(
      0,
    )
    expect(await addButtonEnabled()).to.equal(true)

    await clearPlaylistSelection()
  })

  it('loads an uploader upload list from the URL page and selects every video by default', async () => {
    await clickVisible(S.NAV_SEARCH)
    await waitVisible(S.VIDEO_URL_INPUT)
    await submitSearchUrl(UPLOADER_SMALL.url)
    await waitVisible(
      rowBadge(UPLOADER_SMALL.firstBvid, false),
      60_000,
      'uploader rows never appeared on /playlist',
    )
    await waitForBar(UPLOADER_SMALL.total, UPLOADER_SMALL.total)
    expect(await visibleText(S.PLAYLIST_VIEW)).to.contain(
      UPLOADER_SMALL.ownerName,
    )
    expect(
      (
        await visibleText(
          `${S.PLAYLIST_VIEW} [data-testid="playlist-video-count"]`,
        )
      ).match(/\d+/g) ?? [],
    ).to.deep.equal([String(UPLOADER_SMALL.total)])
    expect(await checkboxState(UPLOADER_SMALL.firstBvid)).to.equal('true')
    expect(
      await visibleCount(rowBadge(UPLOADER_SMALL.firstBvid, true)),
    ).to.equal(0)
    await browser.waitUntil(
      async () =>
        (await browser.$(S.PLAYLIST_URL_INPUT).getValue()) ===
        UPLOADER_SMALL.url,
      {
        timeout: 10_000,
        timeoutMsg: 'playlist URL bar never showed the space URL',
      },
    )
    await saveScreenshot('playlist', 'uploader-loaded')
    await clearPlaylistSelection()
  })

  it('queues one uploader video from the playlist screen', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )
    await switchPlaylist(
      UPLOADER_SMALL.url,
      rowBadge(UPLOADER_SMALL.firstBvid, false),
    )
    await waitForBar(UPLOADER_SMALL.total, UPLOADER_SMALL.total)
    await clearPlaylistSelection()
    await clickRowCheckbox(UPLOADER_SMALL.firstBvid)
    await waitForBar(1, 1)
    await clickVisible(S.BATCH_ADD)
    await waitBarGone()
    await waitVisible(S.TOAST, 10_000, 'no toast after adding')

    await gotoDownloads()
    await browser.waitUntil(
      async () => (await queueRowIds()).includes(UPLOADER_SMALL.firstBvid),
      {
        timeout: 30_000,
        timeoutMsg: 'uploader video never appeared on /downloads',
      },
    )
  })

  it('loads the next uploader page only when the list is scrolled to the end', async () => {
    await holdPlaylistFetches(0)
    await openPlaylistFromUrlPage(UPLOADER_LARGE.url, S.PLAYLIST_VIDEO)
    await browser.waitUntil(async () => (await barCounts()) !== null, {
      timeout: 60_000,
      timeoutMsg: 'uploader selection bar never appeared',
    })
    expect(await visibleText(S.PLAYLIST_VIEW)).to.contain(
      UPLOADER_LARGE.ownerName,
    )
    const firstBar = await barCounts()
    if (!firstBar) throw new Error('precondition: no selection bar')
    expect(
      (
        await visibleText(
          `${S.PLAYLIST_VIEW} [data-testid="playlist-video-count"]`,
        )
      ).match(/\d+/g) ?? [],
    ).to.deep.equal([String(UPLOADER_LARGE.total), String(firstBar.videos)])
    expect(
      await browser.execute(
        () => (window as unknown as FetchWindow).__playlistFetchCommands ?? [],
      ),
    ).to.deep.equal(['fetch_playlist'])

    await scrollListTo(100000)
    await browser.waitUntil(
      async () =>
        (
          await browser.execute(
            () =>
              (window as unknown as FetchWindow).__playlistFetchCommands ?? [],
          )
        ).length >= 2,
      {
        timeout: 30_000,
        timeoutMsg: 'the next uploader page never loaded on scroll',
      },
    )
    expect(
      (
        await browser.execute(
          () =>
            (window as unknown as FetchWindow).__playlistFetchCommands ?? [],
        )
      )[1],
    ).to.equal('fetch_space_page')

    await releasePlaylistFetches()
    await browser.waitUntil(
      async () => {
        const counts = await barCounts()
        return counts !== null && counts.videos > firstBar.videos
      },
      {
        timeout: 30_000,
        timeoutMsg: 'the next uploader page rows never appeared',
      },
    )
    await scrollListTo(100000)
    await browser.waitUntil(
      async () => (await visibleCount(playlistRowSelect)) > 0,
      {
        timeout: 10_000,
        timeoutMsg: 'no uploader rows visible after loading the next page',
      },
    )
    await saveScreenshot('playlist', 'uploader-next-page')
    await clearPlaylistSelection()
  })

  it('accepts every space link form in the playlist URL bar', async () => {
    await openPlaylistFromUrlPage(
      UPLOADER_SMALL.url,
      rowBadge(UPLOADER_SMALL.firstBvid, false),
    )
    await switchPlaylist(
      `https://space.bilibili.com/${UPLOADER_SMALL.mid}`,
      rowBadge(UPLOADER_SMALL.firstBvid, false),
    )
    await switchPlaylist(
      `https://space.bilibili.com/${UPLOADER_SMALL.mid}/upload/video`,
      rowBadge(UPLOADER_SMALL.firstBvid, false),
    )
  })

  it('opens the uploader upload list from a favorites row', async () => {
    await clickVisible(S.NAV_FAVORITE)
    const link = `${S.FAVORITE_ROW} a[href^="/playlist?url="]`
    await waitVisible(
      link,
      30_000,
      'no uploader link in the favorites list (precondition: at least 1 favorite)',
    )
    await clickVisible(link)
    await browser.waitUntil(
      async () =>
        /^https:\/\/space\.bilibili\.com\/\d+\/video$/.test(
          (await browser.$(S.PLAYLIST_URL_INPUT).getValue()) ?? '',
        ),
      {
        timeout: 10_000,
        timeoutMsg: 'playlist URL bar never showed the uploader URL',
      },
    )
    await waitVisible(
      `${S.PLAYLIST_VIDEO} [data-testid="batch-select"]`,
      120_000,
      'uploader rows never appeared',
    )
  })

  it('picks per-batch settings and previews the effective output folder', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )
    await waitVisible(
      S.PLAYLIST_BATCH_PANEL,
      10_000,
      'batch settings not shown before any selection',
    )
    await clearPlaylistSelection()
    await clickRowCheckbox(COLLECTION_SMALL.firstBvid)
    await waitForBar(1, 1)

    expect(
      await browser.$(S.PLAYLIST_SUBFOLDER_TOGGLE).getAttribute('aria-checked'),
    ).to.equal('true')
    expect(await visibleText(S.PLAYLIST_OUTPUT_HINT)).to.contain(
      COLLECTION_SMALL.title,
    )
    await (await browser.$(S.PLAYLIST_SUBFOLDER_TOGGLE)).click()
    await browser.waitUntil(
      async () =>
        (await browser
          .$(S.PLAYLIST_SUBFOLDER_TOGGLE)
          .getAttribute('aria-checked')) === 'false',
      { timeout: 5_000, timeoutMsg: 'subfolder toggle never turned off' },
    )
    expect(await visibleText(S.PLAYLIST_OUTPUT_HINT)).to.not.contain(
      COLLECTION_SMALL.title,
    )
    await (await browser.$(S.PLAYLIST_SUBFOLDER_TOGGLE)).click()
    await browser.waitUntil(
      async () =>
        (await browser
          .$(S.PLAYLIST_SUBFOLDER_TOGGLE)
          .getAttribute('aria-checked')) === 'true',
      { timeout: 5_000, timeoutMsg: 'subfolder toggle never turned back on' },
    )
    expect(await visibleText(S.PLAYLIST_OUTPUT_HINT)).to.contain(
      COLLECTION_SMALL.title,
    )

    let menu = await openMenu(S.PLAYLIST_QUALITY_TRIGGER)
    await pickMenuItem(menu, '360p')
    await waitMenuClosed()
    await browser.waitUntil(
      async () =>
        (
          (await browser.$(S.PLAYLIST_QUALITY_TRIGGER).getText()) ?? ''
        ).includes('360p'),
      { timeout: 5_000, timeoutMsg: 'quality trigger never showed 360p' },
    )

    menu = await openMenu(S.PLAYLIST_AUDIO_TRIGGER)
    await pickMenuItem(menu, '64K')
    await waitMenuClosed()
    await browser.waitUntil(
      async () =>
        ((await browser.$(S.PLAYLIST_AUDIO_TRIGGER).getText()) ?? '').includes(
          '64K',
        ),
      { timeout: 5_000, timeoutMsg: 'audio trigger never showed 64K' },
    )

    menu = await openMenu(S.PLAYLIST_SUBTITLE_TRIGGER)
    await (await menu.$(S.PLAYLIST_SUBMODE('soft'))).click()
    await browser.pause(300)
    expect(
      await menu.isExisting(),
      'subtitle menu should stay open after a mode pick',
    ).to.equal(true)
    await browser.keys('Escape')
    await waitMenuClosed()

    await (await browser.$(S.PLAYLIST_OUTPUT_DIR_BUTTON)).click()
    await browser.waitUntil(
      async () =>
        (await visibleText(S.PLAYLIST_OUTPUT_HINT)).includes(
          batchTargetDirName,
        ),
      {
        timeout: 10_000,
        timeoutMsg: 'output hint never showed the picked folder',
      },
    )
    await waitVisible(S.PLAYLIST_OUTPUT_DIR_RESET, 5_000)
    await saveScreenshot('playlist', 'batch-settings')
    await clickVisible(S.PLAYLIST_OUTPUT_DIR_RESET)
    await browser.waitUntil(
      async () =>
        !(await visibleText(S.PLAYLIST_OUTPUT_HINT)).includes(
          batchTargetDirName,
        ) &&
        (await visibleText(S.PLAYLIST_OUTPUT_HINT)).includes(
          COLLECTION_SMALL.title,
        ),
      {
        timeout: 10_000,
        timeoutMsg: 'output hint never reset to the default folder',
      },
    )
    expect(await visibleCount(S.PLAYLIST_OUTPUT_DIR_RESET)).to.equal(0)

    await clearPlaylistSelection()
  })

  it('carries the batch danmaku target into playlist downloads', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )
    await waitForBar(COLLECTION_SMALL.total, COLLECTION_SMALL.total)
    await clearPlaylistSelection()
    await clickRowCheckbox(COLLECTION_SMALL.firstBvid)
    await waitForBar(1, 1)
    const trigger = await browser.$('[data-testid="batch-danmaku-trigger"]')
    await trigger.waitForExist({
      timeout: 10_000,
      timeoutMsg:
        '[data-testid="batch-danmaku-trigger"] never appeared in the playlist batch panel',
    })
    const menu = await openMenu('[data-testid="batch-danmaku-trigger"]')
    await (await menu.$('[data-testid="batch-danmaku-on"]')).click()
    await browser.waitUntil(
      async () => (await trigger.getAttribute('data-value')) === 'on',
      {
        timeout: 10_000,
        timeoutMsg: 'playlist batch danmaku target never turned on',
      },
    )

    await clickVisible(S.BATCH_ADD)
    await waitBarGone()
    await waitVisible(S.TOAST, 10_000, 'no toast after adding')

    await gotoDownloads()
    await browser.waitUntil(
      async () => (await queueRowIds()).includes(COLLECTION_SMALL.firstBvid),
      {
        timeout: 30_000,
        timeoutMsg: 'the playlist danmaku video never appeared on /downloads',
      },
    )
    await saveScreenshot('playlist', 'batch-danmaku-download')
  })

  it('selects every video by default and keeps the batch settings in view while the list scrolls', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_BIG.url,
      rowBadge(COLLECTION_BIG.firstBvid, true),
    )
    await waitForBar(COLLECTION_BIG.total, COLLECTION_BIG.total, 60_000)
    expect(await checkboxState(COLLECTION_BIG.firstBvid)).to.equal('true')
    await waitVisible(S.PLAYLIST_BATCH_PANEL, 10_000)

    const scrolled = await browser.execute((sel: string) => {
      const scroller = document.querySelector<HTMLElement>(
        `${sel} > .overflow-y-auto`,
      )
      if (!scroller) return false
      scroller.scrollTop = 900
      return scroller.scrollTop > 0
    }, S.PLAYLIST_VIEW)
    expect(scrolled, 'playlist list never scrolled').to.be.true
    await browser.waitUntil(
      async () =>
        browser.execute(
          (panel: string, view: string) => {
            const el = document.querySelector(panel)
            const scroller = document
              .querySelector(view)
              ?.querySelector('.overflow-y-auto')
            if (
              !(el instanceof HTMLElement) ||
              !(scroller instanceof HTMLElement)
            ) {
              return false
            }
            const rect = el.getBoundingClientRect()
            return (
              Math.abs(rect.top - scroller.getBoundingClientRect().top) <= 1 &&
              rect.height > 0 &&
              rect.bottom <= window.innerHeight
            )
          },
          S.PLAYLIST_BATCH_PANEL,
          S.PLAYLIST_VIEW,
        ),
      {
        timeout: 5_000,
        timeoutMsg: 'batch settings are not pinned under the URL bar',
      },
    )
    await saveScreenshot('playlist', 'batch-settings-scrolled')
  })

  it('adds the selection to the queue and clears it from the list', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )
    await clearPlaylistSelection()
    await scrollListTo(150)
    const [rowA, rowB] = await visibleRowBvids()
    if (!rowA || !rowB) {
      throw new Error('precondition: fewer than two rendered rows')
    }
    await clickRowCheckbox(rowA)
    await waitForBar(1, 1)
    await clickRowCheckbox(rowB)
    await waitForBar(2, 2)
    const picked = [rowA, rowB]
    await clickVisible(S.BATCH_ADD)
    await waitBarGone()
    await waitVisible(S.TOAST, 10_000, 'no toast after adding')

    await gotoDownloads()
    await browser.waitUntil(
      async () => {
        const ids = await queueRowIds()
        return picked.every((id) => ids.includes(id))
      },
      {
        timeout: 30_000,
        timeoutMsg: 'queued rows never appeared on /downloads',
      },
    )
    await saveScreenshot('playlist', 'added-to-queue')
    await clearQueueOnDownloads()
  })

  it('saves a finished playlist download inside the titled folder', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SHORT.url,
      rowBadge(COLLECTION_SHORT.firstBvid, true),
    )
    await clearPlaylistSelection()
    await clickRowCheckbox(COLLECTION_SHORT.firstBvid)
    await waitForBar(1, 1)
    await clickVisible(S.BATCH_ADD)
    await waitBarGone()

    await gotoDownloads()
    await waitVisible(
      S.QUEUE_ROW_BY_STATUS('done'),
      240_000,
      'playlist download never finished',
    )
    const folders = fs
      .readdirSync(env.outputDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => name.includes(COLLECTION_SHORT.title))
    expect(folders).to.have.length(1)
    const files = fs.readdirSync(path.join(env.outputDir, folders[0]))
    expect(
      files.filter((file) => file.endsWith('.mp4')).length,
    ).to.be.greaterThan(0)
    expect(
      fs.readdirSync(env.outputDir).filter((file) => file.endsWith('.mp4')),
    ).to.deep.equal([])
    await saveScreenshot('playlist', 'finished-in-titled-folder')
    await clearQueueOnDownloads()
  })

  it('downloads every selected video into the titled folder', async () => {
    const folderOf = () => titledFolder(env.outputDir, COLLECTION_SHORT.title)
    await openPlaylistFromUrlPage(
      COLLECTION_SHORT.url,
      rowBadge(COLLECTION_SHORT.firstBvid, true),
    )
    await clearPlaylistSelection()
    await clickVisible(S.BATCH_SELECT_ALL)
    await waitForBar(4, 4)
    const menu = await openMenu(S.PLAYLIST_QUALITY_TRIGGER)
    await pickMenuItem(menu, '360p')
    await waitMenuClosed()
    const before = countMp4(folderOf())

    await clickVisible(S.BATCH_ADD)
    await waitBarGone()

    await gotoDownloads()
    await browser.waitUntil(async () => countMp4(folderOf()) === before + 4, {
      timeout: 240_000,
      timeoutMsg: 'not every selected video finished inside the titled folder',
    })
    expect(
      fs.readdirSync(env.outputDir).filter((file) => file.endsWith('.mp4')),
    ).to.deep.equal([])
    await saveScreenshot('playlist', 'all-videos-in-titled-folder')
    await clearQueueOnDownloads()
  })

  it('adds the playlist selection with Ctrl+Enter after visiting a video page', async () => {
    const bvid = COLLECTION_SHORT.firstBvid
    const folderOf = () => titledFolder(env.outputDir, COLLECTION_SHORT.title)
    await openPlaylistFromUrlPage(COLLECTION_SHORT.url, rowBadge(bvid, true))
    await clearPlaylistSelection()
    await clickRowCheckbox(bvid)
    await waitForBar(1, 1)
    const menu = await openMenu(S.PLAYLIST_QUALITY_TRIGGER)
    await pickMenuItem(menu, '360p')
    await waitMenuClosed()

    await clickVisible(`${rowSel(bvid)} ${S.PLAYLIST_OPEN_IN_SEARCH}`)
    await waitVisible(S.DATA_PART_LIST, 30_000, 'video parts never rendered')
    await clickVisible(S.APPBAR_BACK)
    await waitVisible(
      rowBadge(bvid, true),
      30_000,
      'back did not return to the playlist',
    )
    await waitForBar(1, 1)
    const before = countMp4(folderOf())

    await pressDownloadChord()
    await waitBarGone()
    await waitVisible(S.TOAST, 10_000, 'no toast after Ctrl+Enter')

    await gotoDownloads()
    await browser.waitUntil(async () => countMp4(folderOf()) === before + 1, {
      timeout: 120_000,
      timeoutMsg: 'Ctrl+Enter did not run the playlist selection',
    })
    expect(
      fs.readdirSync(env.outputDir).filter((file) => file.endsWith('.mp4')),
    ).to.deep.equal([])
    await clearQueueOnDownloads()
  })

  it('skips parts already in the queue on a second add', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_BIG.url,
      rowBadge(COLLECTION_BIG.firstBvid, true),
    )
    const bvid = COLLECTION_BIG.firstBvid

    await clearPlaylistSelection()
    await clickRowCheckbox(bvid)
    await waitForBar(1, 1)
    await clickVisible(S.BATCH_ADD)
    await waitBarGone()
    await waitVisible(S.TOAST, 10_000)
    await gotoDownloads()
    await browser.waitUntil(async () => (await queueRowIds()).includes(bvid), {
      timeout: 30_000,
      timeoutMsg: 'first add never reached /downloads',
    })
    // Let the first toast auto-close, otherwise the count below could
    // match it instead of the duplicate-add toast.
    await waitHidden(S.TOAST, 15_000, 'first toast never auto-closed')

    await clickVisible(S.APPBAR_BACK)
    await waitVisible(S.PLAYLIST_VIEW, 10_000)
    await waitVisible(rowCheckbox(bvid), 10_000)
    await clickRowCheckbox(bvid)
    await waitForBar(1, 1)
    await clickVisible(S.BATCH_ADD)
    await waitBarGone()
    await waitVisible(S.TOAST, 10_000, 'no new toast for the duplicate add')

    await gotoDownloads()
    await browser.waitUntil(
      async () =>
        (await queueRowIds()).filter((id) => id === bvid).length === 1,
      {
        timeout: 10_000,
        timeoutMsg: 'duplicate add did not leave exactly one row',
      },
    )
    await clearQueueOnDownloads()
  })

  it('asks for confirmation before adding more than 50 files and keeps the selection on cancel', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_BIG.url,
      rowBadge(COLLECTION_BIG.firstBvid, true),
    )
    await clearPlaylistSelection()
    await clickRowCheckbox(COLLECTION_BIG.firstBvid)
    await waitForBar(1, 1)
    await clickVisible(S.BATCH_SELECT_ALL)
    await waitForBar(COLLECTION_BIG.total, COLLECTION_BIG.total, 60_000)

    await clickVisible(S.BATCH_ADD)
    await waitVisible(
      S.BATCH_CONFIRM,
      10_000,
      'confirmation dialog never appeared',
    )
    const dialogText = await visibleText(S.BATCH_CONFIRM)
    expect(dialogText).to.contain(String(COLLECTION_BIG.total))
    await clickVisible(S.BATCH_CONFIRM_CANCEL)
    await waitHidden(S.BATCH_CONFIRM, 10_000)
    await waitForBar(COLLECTION_BIG.total, COLLECTION_BIG.total)

    await gotoDownloads()
    expect((await queueRowIds()).length).to.equal(0)
    await clickVisible(S.APPBAR_BACK)
    await waitForBar(COLLECTION_BIG.total, COLLECTION_BIG.total)

    await clickVisible(S.BATCH_ADD)
    await waitVisible(S.BATCH_CONFIRM, 10_000)
    await clickVisible(S.BATCH_CONFIRM_ADD)
    await waitHidden(S.BATCH_CONFIRM, 10_000)
    await waitBarGone()
    await waitVisible(S.TOAST, 10_000, 'no toast after confirming')

    await gotoDownloads()
    await browser.waitUntil(async () => (await queueRowIds()).length > 0, {
      timeout: 30_000,
      timeoutMsg: 'confirmed rows never reached /downloads',
    })
    await waitVisible(
      S.QUEUE_SECTION_SCROLL,
      10_000,
      'large queue section never virtualized',
    )
    await saveScreenshot('playlist', 'confirm-added')
    await clearQueueOnDownloads()
  })

  it('expands a whole series video into its parts when the download starts', async () => {
    await openPlaylistFromUrlPage(
      SERIES_MULTI.url,
      rowBadge(SERIES_MULTI.bvid, false),
    )
    await waitForBar(4, 4, 60_000)
    await clearPlaylistSelection()

    await clickRowCheckbox(SERIES_MULTI.bvid)
    await waitForBar(1, 1)
    expect(await checkboxState(SERIES_MULTI.bvid)).to.equal('true')
    expect(await visibleCount(rowBadge(SERIES_MULTI.bvid, false))).to.equal(1)
    await clickVisible(S.BATCH_ADD)
    await waitBarGone()
    await waitVisible(S.TOAST, 10_000)

    await gotoDownloads()
    await browser.waitUntil(
      async () => {
        const ids = await queueRowIds()
        return (
          ids.length === SERIES_MULTI.parts &&
          ids.every((id) => id === SERIES_MULTI.bvid)
        )
      },
      {
        timeout: 60_000,
        timeoutMsg: 'the whole video never expanded into 12 /downloads rows',
      },
    )
    await clearQueueOnDownloads()
  })

  it('expands a multi-part series video on demand and queues only the picked parts', async () => {
    await openPlaylistFromUrlPage(
      SERIES_MULTI.url,
      rowBadge(SERIES_MULTI.bvid, false),
    )
    const multiBvid = SERIES_MULTI.bvid

    await clearPlaylistSelection()

    await clickVisible(rowBadge(multiBvid, false))
    await browser.waitUntil(
      async () => (await visibleCount(rowPart(multiBvid))) === COLLAPSED_PARTS,
      {
        timeout: 10_000,
        timeoutMsg: `expected ${COLLAPSED_PARTS} collapsed part rows`,
      },
    )
    expect(await visibleCount(rowShowMore(multiBvid))).to.equal(1)
    await clickVisible(rowShowMore(multiBvid))
    await browser.waitUntil(
      async () =>
        (await visibleCount(rowPart(multiBvid))) === SERIES_MULTI.parts,
      { timeout: 10_000, timeoutMsg: 'show-more did not reveal all parts' },
    )
    await saveScreenshot('playlist', 'parts-expanded')

    await clickPartIndex(multiBvid, 0)
    await waitForBar(1, 1)
    expect(await checkboxState(multiBvid)).to.equal('mixed')
    await clickPartIndex(multiBvid, 1)
    await waitForBar(1, 2)

    await clickRowCheckbox(multiBvid)
    await waitForBar(1, SERIES_MULTI.parts)
    expect(await checkboxState(multiBvid)).to.equal('true')
    await clickRowCheckbox(multiBvid)
    await waitBarGone()

    await clickPartIndex(multiBvid, 0)
    await clickPartIndex(multiBvid, 1)
    await clickPartIndex(multiBvid, 2)
    await waitForBar(1, 3)
    await clickVisible(S.BATCH_ADD)
    await waitBarGone()
    await waitVisible(S.TOAST, 10_000)

    await gotoDownloads()
    await browser.waitUntil(
      async () => {
        const ids = await queueRowIds()
        return ids.length === 3 && ids.every((id) => id === multiBvid)
      },
      {
        timeout: 30_000,
        timeoutMsg: 'the 3 picked parts never became 3 /downloads rows',
      },
    )
    await clearQueueOnDownloads()
  })

  it('opens a playlist video on the URL page and returns to the playlist', async () => {
    await openPlaylistFromUrlPage(
      COLLECTION_SMALL.url,
      rowBadge(COLLECTION_SMALL.firstBvid, true),
    )

    await clickVisible(
      `${rowSel(COLLECTION_SMALL.firstBvid)} ${S.PLAYLIST_OPEN_IN_SEARCH}`,
    )
    await waitVisible(S.VIDEO_URL_INPUT, 10_000)
    await browser.waitUntil(
      async () =>
        ((await browser.$(S.VIDEO_URL_INPUT).getValue()) ?? '').includes(
          COLLECTION_SMALL.firstBvid,
        ),
      { timeout: 20_000, timeoutMsg: 'URL page never showed the video URL' },
    )
    await waitVisible(S.DATA_PART_LIST, 30_000, 'video parts never rendered')

    await clickVisible(S.APPBAR_BACK)
    await waitVisible(
      rowBadge(COLLECTION_SMALL.firstBvid, true),
      30_000,
      'back did not return to the playlist screen',
    )
  })

  it('opens the collection from a member video and returns with the app-bar back button', async () => {
    await clickVisible(S.NAV_SEARCH)
    await waitVisible(S.VIDEO_URL_INPUT)
    await submitSearchUrl(MEMBER_VIDEO_URL)
    // Why: the input value already contains the BV id right after
    // submitSearchUrl fills the field, so it proves nothing; the search page
    // only pushes the ?url= entry once the video has fully landed
    // (hasLandedVideo gate in src/pages/search/index.tsx), so location.search
    // is the signal that the fetch actually finished (Issue #1090)
    await browser.waitUntil(
      async () =>
        ((await browser.execute(() => location.search)) ?? '').includes(
          MEMBER_BVID,
        ),
      { timeout: 30_000, timeoutMsg: 'member video URL never landed' },
    )
    await waitVisible(S.DATA_PART_LIST, 30_000, 'member video never loaded')
    await waitVisible(
      S.COLLECTION_LINK,
      15_000,
      'collection link missing on the video',
    )
    await saveScreenshot('playlist', 'collection-link')

    await clickVisible(S.COLLECTION_LINK)
    await waitVisible(
      rowBadge(COLLECTION_SMALL.firstBvid, true),
      30_000,
      'collection did not open from the member video',
    )
    await browser.waitUntil(
      async () => {
        const value = (await browser.$(S.PLAYLIST_URL_INPUT).getValue()) ?? ''
        return (
          value.includes(`sid=${COLLECTION_SMALL.id}`) &&
          value.includes(String(COLLECTION_SMALL.mid))
        )
      },
      {
        timeout: 10_000,
        timeoutMsg: 'playlist URL bar never showed the collection URL',
      },
    )

    await clickVisible(S.APPBAR_BACK)
    await waitVisible(S.VIDEO_URL_INPUT, 10_000)
    await waitVisible(
      S.DATA_PART_LIST,
      30_000,
      'back did not restore the video',
    )
    await browser.waitUntil(
      async () =>
        ((await browser.$(S.VIDEO_URL_INPUT).getValue()) ?? '').includes(
          MEMBER_BVID,
        ),
      {
        timeout: 15_000,
        timeoutMsg: 'URL field never restored the member video',
      },
    )
  })

  it('returns from the playlist screen to the last search entry via the sidebar item', async () => {
    await clickVisible(S.NAV_SEARCH)
    await waitVisible(S.VIDEO_URL_INPUT)
    await clickVisible(S.CLEAR_URL)
    await browser.waitUntil(
      async () => !(await (await browser.$(S.DATA_PART_LIST)).isExisting()),
      {
        timeout: 10_000,
        timeoutMsg: 'part list never closed after clearing the URL',
      },
    )
    await submitSearchUrl(MEMBER_VIDEO_URL)
    // Why: location.search gains the BV id only after the search page fully
    // lands the video and pushes the ?url= entry (hasLandedVideo gate in
    // src/pages/search/index.tsx; flake fix, Issue #1090)
    await browser.waitUntil(
      async () =>
        ((await browser.execute(() => location.search)) ?? '').includes(
          MEMBER_BVID,
        ),
      { timeout: 30_000, timeoutMsg: 'member video URL never landed' },
    )
    await waitVisible(S.DATA_PART_LIST, 30_000, 'member video never loaded')
    await waitVisible(S.COLLECTION_LINK, 15_000)
    await clickVisible(S.COLLECTION_LINK)
    await waitVisible(
      rowBadge(COLLECTION_SMALL.firstBvid, true),
      30_000,
      'collection did not open from the member video',
    )

    const activeOnPlaylist = await browser.execute(
      (sel) =>
        Array.from(document.querySelectorAll(sel))
          .find((el) => el.getClientRects().length > 0)
          ?.getAttribute('aria-current') ?? '',
      S.NAV_SEARCH,
    )
    expect(activeOnPlaylist).to.equal('page')

    await clickVisible(S.NAV_SEARCH)
    await waitVisible(S.VIDEO_URL_INPUT, 10_000)
    await waitVisible(
      S.DATA_PART_LIST,
      30_000,
      'the last search video did not come back',
    )
    await browser.waitUntil(
      async () =>
        ((await browser.$(S.VIDEO_URL_INPUT).getValue()) ?? '').includes(
          MEMBER_BVID,
        ),
      {
        timeout: 15_000,
        timeoutMsg: 'URL field never restored the member video',
      },
    )
  })

  it('restores the loaded video URL in the URL field after a playlist handoff', async () => {
    await clickVisible(S.NAV_SEARCH)
    await waitVisible(S.VIDEO_URL_INPUT)
    await clickVisible(S.CLEAR_URL)
    await browser.waitUntil(
      async () => !(await (await browser.$(S.DATA_PART_LIST)).isExisting()),
      {
        timeout: 10_000,
        timeoutMsg: 'part list never closed after clearing the URL',
      },
    )
    await submitSearchUrl(MEMBER_VIDEO_URL)
    // Why: location.search gains the BV id only after the search page fully
    // lands the video and pushes the ?url= entry (hasLandedVideo gate in
    // src/pages/search/index.tsx; flake fix, Issue #1090)
    await browser.waitUntil(
      async () =>
        ((await browser.execute(() => location.search)) ?? '').includes(
          MEMBER_BVID,
        ),
      { timeout: 30_000, timeoutMsg: 'member video URL never landed' },
    )
    await waitVisible(S.DATA_PART_LIST, 30_000, 'member video never loaded')
    await waitVisible(S.COLLECTION_LINK, 15_000)

    await submitSearchUrl(COLLECTION_SMALL.url)
    await waitVisible(
      rowBadge(COLLECTION_SMALL.firstBvid, true),
      30_000,
      'playlist handoff did not land',
    )

    await clickVisible(S.NAV_SEARCH)
    await waitVisible(S.VIDEO_URL_INPUT, 10_000)
    await browser.waitUntil(
      async () => {
        const value = (await browser.$(S.VIDEO_URL_INPUT).getValue()) ?? ''
        return (
          value.includes(MEMBER_BVID) &&
          !value.includes(`sid=${COLLECTION_SMALL.id}`)
        )
      },
      {
        timeout: 15_000,
        timeoutMsg: 'URL field never resynced to the loaded video',
      },
    )
    await waitVisible(S.DATA_PART_LIST, 30_000)
  })
})
