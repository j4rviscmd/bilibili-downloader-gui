/**
 * LOCAL-REAL E2E: danmaku burn-in end to end.
 *
 * Covers (against the LIVE Bilibili API + real ffmpeg, same as
 * default-subtitle-mode.local.e2e.ts):
 * - the per-part danmaku checkbox driving a real download; the output
 *   file is a real MP4 and the part badge reports the resolved
 *   burn-in state
 * - the danmaku stage column appearing on the running /downloads row
 * - the batch danmaku target reaching parts without an explicit pick
 * - the settings-level default seeding the per-part checkbox
 *
 * Preconditions and selector conventions match default-subtitle-mode:
 * real Firefox cookies (logged in), no other app instance. Every
 * selector is structural (data-testid / roles).
 */

import { expect } from 'chai'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {
  dismissThemeOnboardingIfPresent,
  ensureScreenshotDir,
  saveScreenshot,
  setupDownloadEnv,
  tauriInvoke,
  teardownDownloadEnv,
  waitForMainUI,
  type DownloadEnv,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

const DANMAKU_VIDEO_URL = 'https://www.bilibili.com/video/BV1Ng4D6XE1Q'

const MULTIPART_VIDEO_URL = 'https://www.bilibili.com/video/BV12XvyBtEDF'

const MIN_REAL_MP4_BYTES = 100_000

async function loadRealVideo(url: string, variant: '' | '?p=1' = '') {
  const target = `${url}${variant}`
  const btn = await browser.$('[data-testid="nav-search"]')
  await btn.waitForExist({
    timeout: 15_000,
    timeoutMsg: '[data-testid="nav-search"] never appeared',
  })
  await btn.click()
  const input = await browser.$(S.URL_INPUT)
  await input.waitForDisplayed({
    timeout: 10_000,
    timeoutMsg: `${S.URL_INPUT} not displayed after opening search`,
  })
  await browser.waitUntil(
    async () => {
      const field = await browser.$(S.URL_INPUT)
      await field.click()
      await field.setValue('')
      await field.setValue(target)
      await browser.execute(() => {
        const el = document.activeElement
        if (el instanceof HTMLElement) el.blur()
      })
      await browser.pause(1_000)
      return (
        (await browser.getUrl()).includes(encodeURIComponent(target)) &&
        (await (await browser.$(S.DATA_PART_LIST)).isExisting())
      )
    },
    {
      timeout: 60_000,
      interval: 1_500,
      timeoutMsg: `video ${target} never loaded`,
    },
  )
}

async function selectOnlyFirstPart(): Promise<void> {
  await browser.execute(() => {
    document
      .querySelectorAll<HTMLElement>('[data-part-list] [data-part-index]')
      .forEach((card, index) => {
        const box = card.querySelector<HTMLElement>('[data-slot="checkbox"]')
        if (!box) return
        const want = index === 0
        const has = box.getAttribute('aria-checked') === 'true'
        if (want !== has) box.click()
      })
  })
}

async function openPartOptions(index: number): Promise<void> {
  const card = `[data-part-index="${index}"]`
  const toggle = await browser.$(`${card} button[aria-expanded]`)
  await toggle.waitForExist({
    timeout: 10_000,
    timeoutMsg: `part ${index} options toggle (button[aria-expanded]) never appeared`,
  })
  await browser.waitUntil(
    async () => {
      const state = await toggle.getAttribute('aria-expanded')
      if (state === 'true') return true
      await toggle.click()
      await browser.pause(500)
      return false
    },
    { timeout: 30_000, timeoutMsg: `part ${index} options never expanded` },
  )
}

async function drainQueueBestEffort(): Promise<void> {
  await browser.waitUntil(
    async () => {
      const avatars = await browser.$$(
        `${S.QUEUE_BOTTOM_BAR} [data-slot="avatar"]`,
      )
      return (await avatars.length) === 0
    },
    {
      timeout: 60_000,
      interval: 1_000,
      timeoutMsg: 'queue still has active downloads during cleanup',
    },
  )
  await clearFinished()
  await browser.waitUntil(
    async () => !(await (await browser.$(S.QUEUE_BOTTOM_BAR)).isExisting()),
    {
      timeout: 15_000,
      interval: 500,
      timeoutMsg: `${S.QUEUE_BOTTOM_BAR} still mounted after clearing finished rows`,
    },
  )
}

async function gotoDownloadsViaBar(): Promise<void> {
  const bar = await browser.$(S.QUEUE_BOTTOM_BAR)
  await bar.waitForExist({
    timeout: 15_000,
    timeoutMsg: `${S.QUEUE_BOTTOM_BAR} never appeared`,
  })
  await bar.click()
  await browser.waitUntil(
    async () => {
      const rows = await browser.$$(
        '[data-status="running"], [data-status="pending"], [data-status="done"]',
      )
      return (await rows.length) > 0
    },
    { timeout: 15_000, timeoutMsg: 'expected queue rows after bar click' },
  )
}

// Note: mirrors video.stage_danmaku in src/i18n/locales/*.json — update both
// when a locale's label changes.
async function danmakuStageLabel(): Promise<string> {
  const lang = await browser.execute(() => document.documentElement.lang)
  if (lang.startsWith('ja')) return '弾幕'
  if (lang.startsWith('zh')) return '弹幕'
  if (lang.startsWith('ko')) return '탄막'
  return 'Danmaku'
}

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

async function clearFinished(): Promise<void> {
  await browser.waitUntil(
    async () => {
      const btn = await browser.$(S.QUEUE_CLEAR_FINISHED)
      if (!(await btn.isExisting())) return true
      // Disabled means nothing left to clear (!hasSettled).
      if ((await btn.getAttribute('disabled')) !== null) return true
      await btn.click()
      await browser.pause(600)
      return false
    },
    { timeout: 30_000, timeoutMsg: 'queue never cleared finished rows' },
  )
}

async function clickDownloadDock(): Promise<void> {
  await browser.execute(() => {
    document
      .querySelectorAll<HTMLElement>('.Toastify__toast-container')
      .forEach((c) => (c.style.display = 'none'))
  })
  const button = await browser.$(S.DOWNLOAD_DOCK_BUTTON)
  await button.waitForClickable({ timeout: 10_000 })
  await button.click()
}

function listMp4s(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listMp4s(full))
    else if (entry.name.endsWith('.mp4')) out.push(full)
  }
  return out
}

async function resolveFfmpeg(): Promise<string> {
  const lib = await tauriInvoke<string>('get_current_lib_path')
  if (process.platform === 'win32') {
    return path.join(
      lib,
      'ffmpeg-master-latest-win64-gpl',
      'ffmpeg-master-latest-win64-gpl',
      'bin',
      'ffmpeg.exe',
    )
  }
  if (process.platform === 'linux') {
    return path.join(
      lib,
      'ffmpeg-master-latest-linux64-gpl',
      'ffmpeg-master-latest-linux64-gpl',
      'bin',
      'ffmpeg',
    )
  }
  return path.join(lib, 'ffmpeg', 'ffmpeg')
}

async function probeStreams(ffmpeg: string, file: string): Promise<string> {
  const { promise, resolve } = Promise.withResolvers<string>()
  execFile(ffmpeg, ['-i', file], (_err, _stdout, stderr) =>
    resolve(stderr?.toString() ?? ''),
  )
  return promise
}

async function waitForChecked(
  selector: string,
  msg: string,
  selfHealClick: boolean,
): Promise<void> {
  const box = await browser.$(selector)
  await box.waitForExist({
    timeout: 10_000,
    timeoutMsg: `${selector} never appeared (waiting for the checkbox to exist)`,
  })
  await browser.waitUntil(
    async () => {
      if ((await box.getAttribute('aria-checked')) !== 'true') {
        if (!selfHealClick) return false
        await box.click()
        await browser.pause(300)
      }
      return (await box.getAttribute('aria-checked')) === 'true'
    },
    { timeout: 10_000, timeoutMsg: msg },
  )
}

async function openBatchDanmakuMenu(): Promise<void> {
  const trigger = await browser.$('[data-testid="batch-danmaku-trigger"]')
  await trigger.waitForExist({
    timeout: 10_000,
    timeoutMsg: '[data-testid="batch-danmaku-trigger"] never appeared',
  })
  const menu = await browser.$('[role="menu"]')
  await browser.waitUntil(
    async () => {
      if (!(await menu.isExisting())) {
        await trigger.click()
        await browser.keys('ArrowDown')
        await browser.pause(400)
      }
      return await menu.isExisting()
    },
    { timeout: 10_000, timeoutMsg: 'batch danmaku menu never opened' },
  )
}

describe('local real API: danmaku burn-in', () => {
  let downloadEnv: DownloadEnv | null = null
  let originalDefault: boolean | undefined

  before(async () => {
    ensureScreenshotDir()
    await browser.maximizeWindow()
    await waitForMainUI()
    await dismissThemeOnboardingIfPresent()
    const s = await tauriInvoke<{ defaultDanmaku?: boolean }>('get_settings')
    originalDefault = s.defaultDanmaku
    downloadEnv = await setupDownloadEnv()
  })

  after(async () => {
    try {
      await drainQueueBestEffort()
    } finally {
      try {
        await tauriInvoke('patch_settings', {
          patch: { defaultDanmaku: originalDefault ?? null },
        })
      } catch {
        /* best-effort */
      }
      if (downloadEnv) await teardownDownloadEnv(downloadEnv)
    }
  })

  it('burns danmaku into the downloaded video when the part checkbox is on', async () => {
    await loadRealVideo(DANMAKU_VIDEO_URL)
    await openPartOptions(0)
    await waitForChecked(
      '[data-testid="part-danmaku-1"]',
      'danmaku checkbox never turned on',
      true,
    )
    await saveScreenshot('local', '30-danmaku-checked')
    expect(
      await (
        await browser.$('[data-testid="part-danmaku-badge-1"]')
      ).isExisting(),
      'danmaku badge on the part row',
    ).to.equal(true)

    const before = listMp4s(downloadEnv?.outputDir as string)
    await selectOnlyFirstPart()
    await clickDownloadDock()
    await gotoDownloadsViaBar()
    await (
      await browser.$(
        `${S.QUEUE_PART_ROW} [aria-label="${await danmakuStageLabel()}"]`,
      )
    ).waitForExist({
      timeout: 30_000,
      timeoutMsg: 'danmaku stage column never appeared on the running row',
    })
    await saveScreenshot('local', '30b-danmaku-stage')
    await waitForQueueIdle()

    const fresh = listMp4s(downloadEnv?.outputDir as string).filter(
      (f) => !before.includes(f),
    )
    expect(fresh.length, 'new danmaku-burned mp4').to.equal(1)
    expect(
      fs.statSync(fresh[0]).size,
      'real MP4 bytes (mock-leak floor)',
    ).to.be.at.least(MIN_REAL_MP4_BYTES)
    const ffmpeg = await resolveFfmpeg()
    const streams = await probeStreams(ffmpeg, fresh[0])
    expect(streams, 'readable video stream after the burn-in merge').to.include(
      'Video:',
    )
    await clearFinished()

    await browser.execute(() => window.history.back())
    await (
      await browser.$(S.DATA_PART_LIST)
    ).waitForDisplayed({
      timeout: 15_000,
      timeoutMsg: `${S.DATA_PART_LIST} not displayed after history back`,
    })
    const badge = await browser.$('[data-testid="part-danmaku-badge-1"]')
    await browser.waitUntil(
      async () => (await badge.getAttribute('data-burned-in')) === 'true',
      { timeout: 15_000, timeoutMsg: 'danmaku badge never reported burned-in' },
    )
    await saveScreenshot('local', '31-danmaku-burned')
  })

  it('turns the batch danmaku target on for parts without an explicit pick', async () => {
    await loadRealVideo(MULTIPART_VIDEO_URL)
    await openBatchDanmakuMenu()
    await (await browser.$('[data-testid="batch-danmaku-on"]')).click()
    await browser.waitUntil(
      async () =>
        (await browser
          .$('[data-testid="batch-danmaku-trigger"]')
          .getAttribute('data-value')) === 'on',
      { timeout: 10_000, timeoutMsg: 'batch danmaku target never turned on' },
    )

    await openPartOptions(1)
    await waitForChecked(
      '[data-testid="part-danmaku-2"]',
      'second part did not inherit the batch target',
      false,
    )
    await saveScreenshot('local', '32-danmaku-batch-on')
  })

  it('seeds the parts from the settings default toggled in the UI', async () => {
    const nav = await browser.$('[data-testid="nav-settings"]')
    await nav.waitForExist({
      timeout: 10_000,
      timeoutMsg: '[data-testid="nav-settings"] never appeared',
    })
    await nav.click()
    const cat = await browser.$('[data-category="download"]')
    await cat.waitForDisplayed({
      timeout: 10_000,
      timeoutMsg: 'download settings category never displayed',
    })
    await cat.click()
    const row = await browser.$('[data-testid="setting-default-danmaku"]')
    await row.waitForDisplayed({
      timeout: 10_000,
      timeoutMsg: '[data-testid="setting-default-danmaku"] never displayed',
    })
    const switchEl = await row.$('button[role="switch"]')
    await browser.waitUntil(
      async () => {
        if ((await switchEl.getAttribute('aria-checked')) !== 'true') {
          await switchEl.click()
          await browser.pause(300)
        }
        const persisted = await tauriInvoke<{ defaultDanmaku?: boolean }>(
          'get_settings',
        )
        return (
          (await switchEl.getAttribute('aria-checked')) === 'true' &&
          persisted.defaultDanmaku === true
        )
      },
      {
        timeout: 10_000,
        timeoutMsg: 'default-danmaku switch never persisted on',
      },
    )

    await loadRealVideo(DANMAKU_VIDEO_URL, '?p=1')
    await openPartOptions(0)
    await waitForChecked(
      '[data-testid="part-danmaku-1"]',
      'danmaku checkbox not seeded by the settings default',
      false,
    )
    await saveScreenshot('local', '33-danmaku-default-seeded')

    const navBack = await browser.$('[data-testid="nav-settings"]')
    await navBack.click()
    const rowBack = await browser.$('[data-testid="setting-default-danmaku"]')
    await rowBack.waitForDisplayed({
      timeout: 10_000,
      timeoutMsg:
        '[data-testid="setting-default-danmaku"] not displayed on return',
    })
    const switchBack = await rowBack.$('button[role="switch"]')
    await browser.waitUntil(
      async () => {
        if ((await switchBack.getAttribute('aria-checked')) !== 'false') {
          await switchBack.click()
          await browser.pause(300)
        }
        const persisted = await tauriInvoke<{ defaultDanmaku?: boolean }>(
          'get_settings',
        )
        return (
          (await switchBack.getAttribute('aria-checked')) === 'false' &&
          persisted.defaultDanmaku === false
        )
      },
      {
        timeout: 10_000,
        timeoutMsg: 'default-danmaku switch never persisted off',
      },
    )
  })
})
