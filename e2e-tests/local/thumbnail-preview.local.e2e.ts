/**
 * LOCAL-REAL E2E: thumbnails on the watch history and download history
 * pages open the shared video preview dialog.
 *
 * Never runs in CI (same rationale as the other local/ specs, see
 * url-download.local.e2e.ts). Structural selectors only — the run shares
 * the developer's real settings.json (any language). Requires a logged-in
 * Firefox profile with at least one watch history entry.
 */

import {
  clickVisible,
  dismissThemeOnboardingIfPresent,
  FIXTURE_VIDEO_URL,
  saveScreenshot,
  tauriInvoke,
  waitForMainUI,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

const FIXTURE_BVID = new URL(FIXTURE_VIDEO_URL).pathname.split('/').pop() ?? ''
const SEED_ID = 'e2e-thumb-preview'
const SEEDED_ROW = `${S.HISTORY_ROW}[data-bvid="${FIXTURE_BVID}"]`

// Why: pages stay mounted when hidden (display:none), so existence queries
// also match off-screen copies; count only laid-out nodes
// (.claude/skills/local-e2e/SKILL.md).
async function visibleCount(selector: string): Promise<number> {
  return browser.execute(
    (sel) =>
      Array.from(document.querySelectorAll(sel)).filter(
        (el) => el.getClientRects().length > 0,
      ).length,
    selector,
  )
}

// Why: once the native preview overlay webview exists WebDriver can no longer
// address the main one, so *_preview_player commands are answered at the IPC
// transport (same stub as favorites-add-remove.local.e2e.ts).
async function stubPreviewPlayer(): Promise<void> {
  await browser.execute(() => {
    const realFetch = window.fetch.bind(window)
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input)
      const isIpc = url.protocol === 'ipc:' || url.hostname === 'ipc.localhost'
      const command = decodeURIComponent(url.pathname.slice(1))
      if (!isIpc || !command.endsWith('_preview_player')) {
        return realFetch(input, init)
      }
      return new Response('null', {
        headers: {
          'Tauri-Response': 'ok',
          'content-type': 'application/json',
        },
      })
    }
  })
}

async function openPreview(selector: string): Promise<void> {
  await clickVisible(selector)
  await browser.waitUntil(
    async () => (await visibleCount(S.DIALOG_CONTENT)) === 1,
    {
      timeout: 15_000,
      timeoutMsg: `preview dialog (${S.DIALOG_CONTENT}) never opened`,
    },
  )
}

async function closePreview(): Promise<void> {
  await clickVisible(S.DIALOG_CLOSE)
  await browser.waitUntil(
    async () => (await visibleCount(S.DIALOG_CONTENT)) === 0,
    {
      timeout: 15_000,
      timeoutMsg: `preview dialog (${S.DIALOG_CONTENT}) never closed`,
    },
  )
}

describe('local real app: thumbnail preview from history lists', () => {
  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    await dismissThemeOnboardingIfPresent()
    await stubPreviewPlayer()
    await tauriInvoke('add_history_entry', {
      entry: {
        id: SEED_ID,
        title: 'thumbnail preview fixture',
        bvid: FIXTURE_BVID,
        url: FIXTURE_VIDEO_URL,
        downloadedAt: new Date().toISOString(),
        status: 'completed',
      },
    })
  })

  after(async () => {
    await tauriInvoke('remove_history_entry', { id: SEED_ID })
  })

  it('opens the preview dialog from a watch history row thumbnail', async () => {
    await clickVisible(S.NAV_WATCH_HISTORY)
    await openPreview(`${S.WATCH_HISTORY_ROW} ${S.THUMB_PREVIEW}`)
    await saveScreenshot('thumbnail-preview', '01-watch-history')
    await closePreview()
  })

  it('opens the preview dialog from a download history row thumbnail', async () => {
    await clickVisible(S.NAV_DOWNLOAD_HISTORY)
    await openPreview(`${SEEDED_ROW} ${S.THUMB_PREVIEW}`)
    await saveScreenshot('thumbnail-preview', '02-download-history')
    await closePreview()
  })
})
