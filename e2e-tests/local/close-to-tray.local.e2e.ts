/**
 * LOCAL-REAL E2E: closing the main window hides it to the tray and the
 * download queue keeps draining while it is hidden.
 *
 * Enqueues the real 3-part CM with the default cap (2), closes the main
 * window while a part is still pending, and asserts all 3 part files land —
 * the third part only starts if the hidden webview's queue runner kicked
 * it. Then restores the window via `show_main`.
 *
 * Preconditions mirror the other local specs (see wdio.local.conf.ts):
 * Firefox logged in to bilibili (real cookies) and no other app instance
 * or dev server running — REQUIRED now that single-instance is enabled:
 * a leftover instance makes this launched instance exit immediately.
 */

import { expect } from 'chai'
import fs from 'node:fs'

import {
  E2E_DOWNLOAD_DIR,
  dismissThemeOnboardingIfPresent,
  setupDownloadEnv,
  submitVideoUrl,
  tauriInvoke,
  teardownDownloadEnv,
  waitForMainUI,
  type DownloadEnv,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

/** Real 3-part official CM (the fixture snapshot's source video). */
const CM_VIDEO_URL = 'https://www.bilibili.com/video/BV1FV411d7u7'
const PART_COUNT = 3

/** .mp4 files under the E2E download dir (merged outputs live in
 * per-video subdirectories). */
function listMp4s(): string[] {
  if (!fs.existsSync(E2E_DOWNLOAD_DIR)) return []
  return fs
    .readdirSync(E2E_DOWNLOAD_DIR, { recursive: true })
    .map(String)
    .filter((name) => name.endsWith('.mp4') && !name.endsWith('.part.mp4'))
}

/** OS-level visibility of the main window (not CSS display). */
function isMainWindowVisible(): Promise<boolean> {
  return tauriInvoke<boolean>('plugin:window|is_visible', { label: 'main' })
}

/** Navigates to the URL page via the i18n-proof sidebar testid, then
 * loads the given real video. */
async function loadRealVideo(url: string): Promise<void> {
  const btn = await browser.$(S.NAV_SEARCH)
  await btn.waitForExist({ timeout: 15_000 })
  await btn.click()
  const input = await browser.$(S.URL_INPUT)
  await input.waitForExist({ timeout: 10_000 })
  await submitVideoUrl(url)
}

/** Clicks the download dock button once it becomes clickable. */
async function clickDownloadDock(): Promise<void> {
  const button = await browser.$(S.DOWNLOAD_DOCK_BUTTON)
  await button.waitForClickable({ timeout: 10_000 })
  await button.click()
}

/** Navigates via the queue bottom bar (structural, i18n-proof). */
async function gotoDownloadsViaBar(): Promise<void> {
  const bar = await browser.$(S.QUEUE_BOTTOM_BAR)
  await bar.waitForExist({ timeout: 15_000 })
  await bar.click()
  await browser.waitUntil(
    async () => {
      // QUEUE_ROW_BY_STATUS is scoped to the /downloads rows, so this wait
      // must not pass before the /downloads transition.
      const rows = await browser.$$(
        ['running', 'pending', 'done']
          .map((status) => S.QUEUE_ROW_BY_STATUS(status))
          .join(', '),
      )
      return (await rows.length) > 0
    },
    { timeout: 15_000, timeoutMsg: 'expected queue rows after bar click' },
  )
}

/** Waits until the persistent bottom bar shows no active parts — the
 * whole queue has settled. */
async function waitForQueueIdle(): Promise<void> {
  await browser.waitUntil(
    async () => {
      const avatars = await browser.$$(
        `${S.QUEUE_BOTTOM_BAR} [data-slot="avatar"]`,
      )
      return (await avatars.length) === 0
    },
    {
      timeout: 300_000,
      interval: 1_000,
      timeoutMsg: 'expected the queue to go idle (no active avatars)',
    },
  )
}

describe('local real API: close to tray keeps the queue running', () => {
  let env: DownloadEnv
  let savedPrefs: { closeToTray?: boolean; maxConcurrentDownloads?: number }

  before(async () => {
    await waitForMainUI()
    // Standalone runs skip the 00-theme-onboarding spec that completes the
    // dialog the seeded pre-preset user opens with; a no-op otherwise.
    await dismissThemeOnboardingIfPresent()
    savedPrefs = await tauriInvoke<{
      closeToTray?: boolean
      maxConcurrentDownloads?: number
    }>('get_settings')
    env = await setupDownloadEnv()
    await tauriInvoke('patch_settings', {
      patch: { closeToTray: true, maxConcurrentDownloads: 2 },
    })
  })

  after(async () => {
    await teardownDownloadEnv(env)
    const restore: Record<string, unknown> = {}
    if (savedPrefs.closeToTray !== undefined)
      restore.closeToTray = savedPrefs.closeToTray
    if (savedPrefs.maxConcurrentDownloads !== undefined)
      restore.maxConcurrentDownloads = savedPrefs.maxConcurrentDownloads
    if (Object.keys(restore).length > 0) {
      await tauriInvoke('patch_settings', { patch: restore }).catch(
        () => undefined,
      )
    }
  })

  it('downloads the pending part while the window is hidden, then restores the window', async () => {
    // All 3 parts are selected by default on load.
    await loadRealVideo(CM_VIDEO_URL)
    await clickDownloadDock()
    await gotoDownloadsViaBar()

    // Close only while a part has not started yet (default cap 2): the
    // third file below then proves the hidden webview kicked it.
    await browser.waitUntil(
      async () => {
        const running = await browser.$$(S.QUEUE_ROW_BY_STATUS('running'))
        const pending = await browser.$$(S.QUEUE_ROW_BY_STATUS('pending'))
        return (await running.length) > 0 && (await pending.length) > 0
      },
      { timeout: 30_000, timeoutMsg: 'expected a running and a pending part' },
    )

    await tauriInvoke('request_main_window_close')
    await browser.waitUntil(
      async () => (await isMainWindowVisible()) === false,
      {
        timeout: 15_000,
        timeoutMsg: 'expected the main window to be hidden to the tray',
      },
    )

    const pendingAtHide = await browser.$$(S.QUEUE_ROW_BY_STATUS('pending'))
    expect(pendingAtHide.length).to.be.above(0)

    await browser.waitUntil(async () => listMp4s().length >= PART_COUNT, {
      timeout: 300_000,
      interval: 1_000,
      timeoutMsg: `expected ${PART_COUNT} downloaded parts while hidden`,
    })

    await tauriInvoke('show_main')
    await waitForMainUI()
    expect(await isMainWindowVisible()).to.equal(true)
    await waitForQueueIdle()
  })
})
