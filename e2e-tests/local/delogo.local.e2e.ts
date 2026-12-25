/**
 * LOCAL-REAL E2E: logo watermark removal end to end against the real app
 * (Tauri + the bundled ffmpeg) — page entry, frame capture, box drawing
 * with the keyboard history, and the written output.
 *
 * Two WebDriver limits shape this spec:
 * - Native file dialogs cannot be driven, so the two dialog plugin commands
 *   are answered at the IPC transport (`window.fetch` to the `ipc`
 *   protocol): `open` returns the committed fixture and `save` a path in a
 *   temp dir. `window.__TAURI_INTERNALS__` is defined with non-writable
 *   properties, hence the transport-level stub.
 * - tauri-webdriver's pointer actions reach the page as mouse events only
 *   (no pointer events), so the drag is dispatched as PointerEvents on the
 *   stage. Everything else — duration probe, frame extraction, the delogo
 *   encode — is the real backend.
 *
 * Preconditions mirror the other local specs (see wdio.local.conf.ts): no
 * other app instance or dev server running. Bilibili cookies are not
 * needed. Tests are order-dependent by design (suite convention): the
 * picked video and the drawn box carry over into the removal step.
 */

import { expect } from 'chai'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  E2E_DOWNLOAD_DIR,
  dismissThemeOnboardingIfPresent,
  saveScreenshot,
  tauriInvoke,
  waitForMainUI,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

const FIXTURE = fileURLToPath(
  new URL('../fixtures/media/logo-sample.mp4', import.meta.url),
)
/** Coded size of the fixture (see generate-media.sh). */
const FRAME = { width: 320, height: 240 }
/** Video-px centre of the fixture's white box. */
const BOX_CENTRE = { x: 40, y: 205 }
/** Luma at BOX_CENTRE: white in the source, interpolated after delogo. */
const WHITE_LUMA = 240
const REMOVED_LUMA = 200

type Point = { x: number; y: number }
type FrameProbe = { width: number; height: number; luma: number }
type Internals = {
  invoke: (command: string, args?: unknown, options?: unknown) => unknown
}
type ParkedWindow = {
  __delogoProbe?: { ok?: FrameProbe; err?: string }
  __e2eRealFetch?: typeof fetch
}

/**
 * Answers `plugin:dialog|open` / `plugin:dialog|save` in-page for the rest
 * of the session (see the header). Tauri's transport POSTs each command to
 * `<ipc protocol>://localhost/<command>` and routes the JSON body back to
 * the `Tauri-Callback` id, so a plain `Response` resolves the app's
 * `open()` / `save()` like the native dialog would.
 */
async function stubFileDialogs(
  openPath: string,
  savePath: string,
): Promise<void> {
  await browser.execute(
    (openPath: string, savePath: string) => {
      const w = window as unknown as ParkedWindow
      const realFetch = (w.__e2eRealFetch ??= window.fetch.bind(window))
      window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(input instanceof Request ? input.url : input)
        const isIpc =
          url.protocol === 'ipc:' || url.hostname === 'ipc.localhost'
        const command = decodeURIComponent(url.pathname.slice(1))
        const stubbed = !isIpc
          ? undefined
          : command === 'plugin:dialog|open'
            ? openPath
            : command === 'plugin:dialog|save'
              ? savePath
              : undefined
        if (stubbed === undefined) return realFetch(input, init)
        return new Response(JSON.stringify(stubbed), {
          headers: {
            'Tauri-Response': 'ok',
            'content-type': 'application/json',
          },
        })
      }
    },
    openPath,
    savePath,
  )
}

async function openDelogoPage(): Promise<void> {
  const nav = await browser.$(S.NAV_DELOGO)
  await nav.waitForExist({ timeout: 15_000 })
  await nav.click()
  await (await browser.$(S.DELOGO_STAGE)).waitForExist({ timeout: 10_000 })
}

function boxCount(): Promise<number> {
  return browser.$$(S.DELOGO_BOX).then((boxes) => boxes.length)
}

/** Natural size of the rendered frame image, or null until it decoded. */
function renderedFrameSize(): Promise<{
  width: number
  height: number
} | null> {
  return browser.execute((selector: string) => {
    const img = document.querySelector(`${selector} img`)
    return img instanceof HTMLImageElement &&
      img.complete &&
      img.naturalWidth > 0
      ? { width: img.naturalWidth, height: img.naturalHeight }
      : null
  }, S.DELOGO_STAGE)
}

/** Left mouse drag between two video-px points of the stage. */
function dragOnStage(from: Point, to: Point): Promise<void> {
  return browser.execute(
    (selector: string, from: Point, to: Point, frameWidth: number) => {
      const el = document.querySelector(selector)
      if (!(el instanceof HTMLElement)) throw new Error('stage not found')
      el.scrollIntoView({ block: 'center' })
      const { x, y, width } = el.getBoundingClientRect()
      const scale = width / frameWidth
      const client = (p: Point): Point => ({
        x: Math.round(x + p.x * scale),
        y: Math.round(y + p.y * scale),
      })
      const fire = (type: string, p: Point): void => {
        el.dispatchEvent(
          new PointerEvent(type, {
            clientX: p.x,
            clientY: p.y,
            button: 0,
            pointerId: 1,
            pointerType: 'mouse',
            isPrimary: true,
            bubbles: true,
            cancelable: true,
          }),
        )
      }
      fire('pointerdown', client(from))
      fire('pointermove', client(to))
      fire('pointerup', client(to))
    },
    S.DELOGO_STAGE,
    from,
    to,
    FRAME.width,
  )
}

/**
 * Grabs the frame at 1s of `filePath` through the app's own command and
 * reports its size plus the luma at BOX_CENTRE. The work parks its result
 * on window and the caller polls (same pattern as tauriInvoke: the
 * promise chain stays inside a synchronous script).
 */
async function sampleFrame(filePath: string): Promise<FrameProbe> {
  await browser.execute(
    (filePath: string, centre: Point) => {
      const w = window as unknown as ParkedWindow
      w.__delogoProbe = undefined
      const { invoke } = (
        window as unknown as { __TAURI_INTERNALS__: Internals }
      ).__TAURI_INTERNALS__
      const frame = invoke('extract_video_frame', {
        inputPath: filePath,
        timeSec: 1,
      }) as Promise<ArrayBuffer>
      frame
        .then(async (bytes) => {
          const bitmap = await createImageBitmap(
            new Blob([bytes], { type: 'image/jpeg' }),
          )
          const canvas = document.createElement('canvas')
          canvas.width = bitmap.width
          canvas.height = bitmap.height
          const ctx = canvas.getContext('2d')
          if (!ctx) throw new Error('canvas 2d context unavailable')
          ctx.drawImage(bitmap, 0, 0)
          const [r, g, b] = ctx.getImageData(centre.x, centre.y, 1, 1).data
          return {
            width: bitmap.width,
            height: bitmap.height,
            luma: (r + g + b) / 3,
          }
        })
        .then(
          (ok: FrameProbe) => {
            w.__delogoProbe = { ok }
          },
          (error: unknown) => {
            w.__delogoProbe = { err: String(error) }
          },
        )
    },
    filePath,
    BOX_CENTRE,
  )
  await browser.waitUntil(
    async () =>
      browser.execute(
        () => (window as unknown as ParkedWindow).__delogoProbe !== undefined,
      ),
    { timeout: 15_000, timeoutMsg: `frame probe of ${filePath} timed out` },
  )
  const probe = await browser.execute(
    () => (window as unknown as ParkedWindow).__delogoProbe,
  )
  if (!probe?.ok) throw new Error(`frame probe failed: ${probe?.err}`)
  return probe.ok
}

describe('logo watermark removal', () => {
  // Lives under the runner-managed download dir (cleaned up front and on
  // completion), so a hard-killed run never leaves files behind.
  const outputPath = path.join(E2E_DOWNLOAD_DIR, 'logo-removed.mp4')

  before(async () => {
    fs.mkdirSync(E2E_DOWNLOAD_DIR, { recursive: true })
    fs.rmSync(outputPath, { force: true })
    await waitForMainUI()
    await dismissThemeOnboardingIfPresent()
    await stubFileDialogs(FIXTURE, outputPath)
    await openDelogoPage()
  })

  after(() => {
    fs.rmSync(outputPath, { force: true })
  })

  it('opens from the sidebar and shows the empty state', async () => {
    expect(await (await browser.$(`${S.DELOGO_STAGE} img`)).isExisting()).to.be
      .false
    expect(await (await browser.$(S.DELOGO_REMOVE_BUTTON)).isEnabled()).to.be
      .false
    expect(await (await browser.$(S.DELOGO_UNDO_BUTTON)).isEnabled()).to.be
      .false
    expect(await (await browser.$(S.DELOGO_REDO_BUTTON)).isEnabled()).to.be
      .false
    await saveScreenshot('delogo', '01-empty')
  })

  it('loads the video, shows a frame and enables seeking', async () => {
    expect(
      await tauriInvoke<number | null>('probe_video_duration', {
        inputPath: FIXTURE,
      }),
    ).to.be.closeTo(2, 0.1)

    await (await browser.$(S.DELOGO_BROWSE_BUTTON)).click()
    await browser.waitUntil(async () => (await renderedFrameSize()) !== null, {
      timeout: 15_000,
      timeoutMsg: 'the captured frame never rendered',
    })
    expect(await renderedFrameSize()).to.deep.equal(FRAME)
    // The unit label carries the frame size: it appears once the hook
    // learned the size from the img load, i.e. once dragging is accepted.
    await browser.waitUntil(
      async () =>
        browser.execute(() => document.body.innerText.includes('320×240')),
      { timeout: 10_000, timeoutMsg: 'the frame size never reached the form' },
    )

    const thumb = await browser.$(S.DELOGO_SEEK_THUMB)
    expect(
      await (await browser.$(`${S.DELOGO_SEEK} [data-disabled]`)).isExisting(),
    ).to.be.false
    expect(await thumb.getAttribute('aria-valuenow')).to.equal('1')
    expect(await thumb.getAttribute('aria-valuemax')).to.equal('1.9')
    expect(await boxCount()).to.equal(0)
  })

  it('draws a box by dragging, then undoes and redoes it from the keyboard', async () => {
    await dragOnStage({ x: 8, y: 188 }, { x: 72, y: 222 })
    await browser.waitUntil(async () => (await boxCount()) === 1, {
      timeout: 5_000,
      timeoutMsg: 'the drag never created a box',
    })
    expect(await (await browser.$(S.DELOGO_UNDO_BUTTON)).isEnabled()).to.be.true
    await saveScreenshot('delogo', '02-box-drawn')

    await browser.keys(['Control', 'z'])
    await browser.waitUntil(async () => (await boxCount()) === 0, {
      timeout: 5_000,
      timeoutMsg: 'Ctrl+Z never removed the box',
    })
    expect(await (await browser.$(S.DELOGO_REDO_BUTTON)).isEnabled()).to.be.true

    await browser.keys(['Control', 'y'])
    await browser.waitUntil(async () => (await boxCount()) === 1, {
      timeout: 5_000,
      timeoutMsg: 'Ctrl+Y never restored the box',
    })
  })

  it('removes the logo and writes a new video', async () => {
    const before = await sampleFrame(FIXTURE)
    expect(before.width).to.equal(FRAME.width)
    expect(before.height).to.equal(FRAME.height)
    expect(before.luma).to.be.at.least(WHITE_LUMA)

    await (await browser.$(S.DELOGO_CHOOSE_OUTPUT_BUTTON)).click()
    const remove = await browser.$(S.DELOGO_REMOVE_BUTTON)
    await remove.waitForEnabled({ timeout: 10_000 })
    await remove.click()
    const reveal = await browser.$(S.DELOGO_REVEAL_BUTTON)
    await browser.waitUntil(
      async () =>
        (await reveal.getAttribute('class'))?.includes('invisible') === false,
      { timeout: 60_000, timeoutMsg: 'logo removal never finished' },
    )
    expect(fs.statSync(outputPath).size).to.be.greaterThan(1024)

    const after = await sampleFrame(outputPath)
    expect(after.width).to.equal(FRAME.width)
    expect(after.height).to.equal(FRAME.height)
    expect(after.luma).to.be.at.most(REMOVED_LUMA)
    await saveScreenshot('delogo', '03-removed')
  })
})
