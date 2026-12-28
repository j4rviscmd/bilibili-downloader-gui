/**
 * LOCAL-REAL E2E: the Subtitle Export tool page end to end against the
 * live Bilibili API (same preconditions as
 * default-subtitle-mode.local.e2e.ts: real Firefox cookies, no other app
 * instance or dev server).
 *
 * Covers:
 * - page entry from the sidebar and loading a real video's subtitle lists
 * - picking the output folder (the native directory dialog is answered at
 *   the IPC transport, see `stubFileDialogs`)
 * - every selected language written as `<default title>.<lan>.srt` with
 *   SRT cue timing lines
 * - an existing file is never overwritten: it stays byte-identical and its
 *   language is reported as failed while the others succeed
 *
 * Every selector is structural (data-testid): the app language can be
 * anything, so no localized UI strings are matched.
 */

import { expect } from 'chai'
import fs from 'node:fs'
import path from 'node:path'
import {
  E2E_DOWNLOAD_DIR,
  dismissThemeOnboardingIfPresent,
  saveScreenshot,
  setupDownloadEnv,
  stubFileDialogs,
  tauriInvoke,
  teardownDownloadEnv,
  waitForMainUI,
  type DownloadEnv,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

/** Real video with CC subtitles (same source as default-subtitle-mode). */
const SUBTITLE_VIDEO_URL = 'https://www.bilibili.com/video/BV1Ng4D6XE1Q'
const VIDEO_ID = 'BV1Ng4D6XE1Q'

type VideoInfo = {
  bvid: string
  parts: Array<{ cid: number; defaultTitle: string }>
}
type Subtitle = { lan: string }

/** SRT cue header: an index line followed by a `-->` timestamp pair. */
const SRT_CUE = /\d+\r?\n\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}/

async function clickIfEnabled(selector: string): Promise<boolean> {
  return browser.execute((sel: string) => {
    const el = Array.from(document.querySelectorAll(sel)).find(
      (node) => node.getClientRects().length > 0,
    )
    if (el instanceof HTMLButtonElement && !el.disabled) {
      el.click()
      return true
    }
    return false
  }, selector)
}

describe('subtitle export page', () => {
  let downloadEnv: DownloadEnv | undefined

  before(async () => {
    await waitForMainUI()
    await dismissThemeOnboardingIfPresent()
    downloadEnv = await setupDownloadEnv()
    await stubFileDialogs(E2E_DOWNLOAD_DIR, '')
    const nav = await browser.$(S.NAV_SUBTITLE_EXPORT)
    await nav.waitForExist({ timeout: 15_000 })
    await nav.click()
    await (
      await browser.$(S.SUBTITLE_EXPORT_URL)
    ).waitForExist({
      timeout: 10_000,
    })
    await (await browser.$(S.SUBTITLE_EXPORT_PICK_DIR)).click()
  })

  after(async () => {
    if (downloadEnv) await teardownDownloadEnv(downloadEnv)
  })

  it('saves every selected subtitle as SRT and never overwrites an existing file', async () => {
    const env = downloadEnv as DownloadEnv
    const info = await tauriInvoke<VideoInfo>('fetch_video_info', {
      videoId: VIDEO_ID,
    })
    const perPart = await Promise.all(
      info.parts.map((part) =>
        tauriInvoke<Subtitle[]>('fetch_subtitles_for_part', {
          bvid: info.bvid,
          cid: part.cid,
        }),
      ),
    )
    const total = perPart.reduce((count, subs) => count + subs.length, 0)
    expect(total, 'the fixture video must expose subtitles').to.be.greaterThan(
      1,
    )

    const keptPart = perPart.findIndex((subs) => subs.length > 0)
    const keptName = `${info.parts[keptPart].defaultTitle}.${perPart[keptPart][0].lan}.srt`
    const keptFile = path.join(env.outputDir, keptName)
    fs.writeFileSync(keptFile, 'KEEP')

    const input = await browser.$(S.SUBTITLE_EXPORT_URL)
    await input.setValue(SUBTITLE_VIDEO_URL)
    await (await browser.$(S.SUBTITLE_EXPORT_LOAD)).click()
    await (
      await browser.$(S.SUBTITLE_EXPORT_PARTS_READY)
    ).waitForExist({
      timeout: 60_000,
    })
    await browser.waitUntil(
      async () => clickIfEnabled(S.SUBTITLE_EXPORT_SAVE),
      {
        timeout: 15_000,
        timeoutMsg: `save button (${S.SUBTITLE_EXPORT_SAVE}) never became enabled`,
      },
    )
    await browser.waitUntil(
      async () => {
        const saved = await browser.$$(S.SUBTITLE_EXPORT_RESULT_SAVED)
        const failed = await browser.$$(S.SUBTITLE_EXPORT_RESULT_FAILED)
        return saved.length === total - 1 && failed.length === 1
      },
      { timeout: 90_000, timeoutMsg: 'per-language results never settled' },
    )

    expect(fs.readFileSync(keptFile, 'utf8')).to.equal('KEEP')
    const written = fs
      .readdirSync(env.outputDir)
      .filter((file) => file.endsWith('.srt') && file !== keptName)
    expect(written).to.have.length(total - 1)
    for (const file of written) {
      expect(fs.readFileSync(path.join(env.outputDir, file), 'utf8')).to.match(
        SRT_CUE,
      )
    }
    expect(await (await browser.$(S.SUBTITLE_EXPORT_REVEAL)).isEnabled()).to.be
      .true
    await saveScreenshot('subtitle-export', 'saved')
  })

  it('saves only the one language checked on an unselected part', async () => {
    const env = downloadEnv as DownloadEnv
    // A pristine output dir keeps this scenario to exactly one file.
    fs.rmSync(env.outputDir, { recursive: true, force: true })
    fs.mkdirSync(env.outputDir, { recursive: true })

    await (await browser.$(S.SUBTITLE_EXPORT_CLEAR)).click()
    // Clearing also drops the output folder override, so pick it again.
    await (await browser.$(S.SUBTITLE_EXPORT_PICK_DIR)).click()
    const input = await browser.$(S.SUBTITLE_EXPORT_URL)
    await input.setValue(SUBTITLE_VIDEO_URL)
    await (await browser.$(S.SUBTITLE_EXPORT_LOAD)).click()
    await (
      await browser.$(S.SUBTITLE_EXPORT_PARTS_READY)
    ).waitForExist({
      timeout: 60_000,
    })

    const info = await tauriInvoke<VideoInfo>('fetch_video_info', {
      videoId: VIDEO_ID,
    })
    // Uncheck every part: all languages drop out with it.
    for (const part of info.parts) {
      await (await browser.$(S.SUBTITLE_EXPORT_PART(part.cid))).click()
    }
    const first = info.parts[0]
    const subs = await tauriInvoke<Subtitle[]>('fetch_subtitles_for_part', {
      bvid: info.bvid,
      cid: first.cid,
    })
    const picked = subs[subs.length - 1].lan
    // Checking one language on the unselected part re-selects just that track.
    await (
      await browser.$(S.SUBTITLE_EXPORT_LANGUAGE(first.cid, picked))
    ).click()
    await browser.waitUntil(
      async () => clickIfEnabled(S.SUBTITLE_EXPORT_SAVE),
      {
        timeout: 15_000,
        timeoutMsg: `save button (${S.SUBTITLE_EXPORT_SAVE}) never became enabled`,
      },
    )
    await (
      await browser.$(S.SUBTITLE_EXPORT_RESULT_SAVED)
    ).waitForExist({
      timeout: 60_000,
    })

    const written = fs
      .readdirSync(env.outputDir)
      .filter((file) => file.endsWith('.srt'))
    expect(written).to.deep.equal([`${first.defaultTitle}.${picked}.srt`])
    await saveScreenshot('subtitle-export', 'single-language')
  })
})
