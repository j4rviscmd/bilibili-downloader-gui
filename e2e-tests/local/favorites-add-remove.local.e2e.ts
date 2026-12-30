/**
 * LOCAL-REAL E2E: favorite add / remove against the LIVE Bilibili API with
 * the developer's real cookies (issue #1036).
 *
 * Every case leaves the account exactly as it found it: a video is added to
 * the default folder only to be removed again in the same case, and the
 * toggle case flips the checkbox twice. Structural selectors only (testids):
 * the run shares the developer's real settings.json, so the UI may render in
 * any language.
 *
 * Preconditions (suite convention, see wdio.local.conf.ts): Firefox logged
 * in to bilibili, no other app instance or dev server running, at least 1
 * favorite in the default folder.
 */

import { expect } from 'chai'

import {
  clickVisible,
  dismissThemeOnboardingIfPresent,
  FIXTURE_VIDEO_URL,
  saveScreenshot,
  submitKeywordSearch,
  waitForMainUI,
} from '../helpers/app.helpers'
import * as S from '../helpers/selectors'

const FIXTURE_BVID = new URL(FIXTURE_VIDEO_URL).pathname.split('/').pop() ?? ''
const FIXTURE_ROW = `${S.FAVORITE_ROW}[data-bvid="${FIXTURE_BVID}"]`
const FIXTURE_CARD = `[data-testid="video-card-grid"] li[data-bvid="${FIXTURE_BVID}"]`
const FIXTURE_CARD_STAR = `${FIXTURE_CARD} ${S.FAVORITED_STAR}`
const SHELF_CARD =
  '[data-testid="video-card-grid"][data-variant="featured"] li[data-bvid]'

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

/** Loads a video by pushing its ?url= entry (no typing in the URL field). */
async function openVideoByUrlEntry(url: string): Promise<void> {
  await browser.execute((videoUrl) => {
    window.history.pushState(
      {},
      '',
      `/search?url=${encodeURIComponent(videoUrl)}`,
    )
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, url)
  await browser.waitUntil(
    async () => {
      const field = await browser.$(S.URL_INPUT)
      return (
        (await field.isExisting()) &&
        (await field.getValue()).replace(/\/+$/, '') === url
      )
    },
    { timeout: 30_000, timeoutMsg: 'video never loaded from the ?url= entry' },
  )
}

/**
 * Answers the preview-player overlay commands in-page for the rest of the
 * session, so the preview dialog opens without the native player webview —
 * once that webview exists WebDriver can no longer address the main one
 * (`window.__TAURI_INTERNALS__` is non-writable, hence the transport stub,
 * same as delogo.local.e2e.ts).
 */
async function stubPreviewPlayer(): Promise<void> {
  await browser.execute(() => {
    const w = window as unknown as {
      __e2eRealFetch?: typeof fetch
      __e2ePreviewCommands?: string[]
    }
    const realFetch = (w.__e2eRealFetch ??= window.fetch.bind(window))
    const recorded: string[] = []
    w.__e2ePreviewCommands = recorded
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input)
      const isIpc = url.protocol === 'ipc:' || url.hostname === 'ipc.localhost'
      const command = decodeURIComponent(url.pathname.slice(1))
      if (!isIpc || !command.endsWith('_preview_player')) {
        return realFetch(input, init)
      }
      recorded.push(command)
      return new Response('null', {
        headers: {
          'Tauri-Response': 'ok',
          'content-type': 'application/json',
        },
      })
    }
  })
}

/** `data-checked` of the laid-out default folder row. */
async function defaultFolderChecked(): Promise<string | null> {
  return browser.execute((sel) => {
    const row = Array.from(document.querySelectorAll(sel)).find(
      (el) => el.getClientRects().length > 0,
    )
    return row ? row.getAttribute('data-checked') : null
  }, S.FAVORITE_DEFAULT_ROW)
}

/** State of the laid-out preview favorite button; null when it is not on screen. */
async function favoriteAddState(): Promise<{
  pressed: string | null
  disabled: boolean
} | null> {
  return browser.execute((sel) => {
    const button = Array.from(document.querySelectorAll(sel)).find(
      (el) => el.getClientRects().length > 0,
    )
    return button
      ? {
          pressed: button.getAttribute('aria-pressed'),
          disabled: (button as HTMLButtonElement).disabled,
        }
      : null
  }, S.FAVORITE_ADD)
}

/** `aria-expanded` of the laid-out picker trigger; null when no trigger is on screen. */
async function pickerExpanded(): Promise<string | null> {
  return browser.execute((sel) => {
    const button = Array.from(document.querySelectorAll(sel)).find(
      (el) => el.getClientRects().length > 0,
    )
    return button?.getAttribute('aria-expanded') ?? null
  }, S.FAVORITE_BUTTON)
}

/**
 * Opens the picker on the loaded video. Idempotent: the URL page stays
 * mounted while hidden, so a picker left open before navigating away is
 * still open on return — clicking then would close it. Rows can also keep
 * their layout during the close animation, so the trigger's own state is
 * the source of truth, not the row count.
 */
async function openPicker(): Promise<void> {
  await browser.waitUntil(
    async () => (await visibleCount(S.FAVORITE_BUTTON)) > 0,
    { timeout: 30_000, timeoutMsg: 'favorite button never appeared' },
  )
  if ((await pickerExpanded()) !== 'true') {
    await clickVisible(S.FAVORITE_BUTTON)
  }
  await browser.waitUntil(
    async () =>
      (await pickerExpanded()) === 'true' &&
      (await visibleCount(S.FAVORITE_DEFAULT_ROW)) > 0,
    { timeout: 30_000, timeoutMsg: 'folder list never opened' },
  )
}

/** Closes the picker when it is open (same source of truth as `openPicker`). */
async function closePicker(): Promise<void> {
  if ((await pickerExpanded()) !== 'true') return
  await clickVisible(S.FAVORITE_BUTTON)
  await browser.waitUntil(
    async () =>
      (await pickerExpanded()) === 'false' &&
      (await visibleCount(S.FAVORITE_FOLDER_ROW)) === 0,
    { timeout: 10_000, timeoutMsg: 'folder list never closed' },
  )
}

/** Waits until the default-folder checkbox is interactive again, i.e. the in-flight write settled (the picker disables it while pending). */
async function waitForWriteSettled(): Promise<void> {
  await browser.waitUntil(
    async () =>
      browser.execute((sel) => {
        const checkbox = Array.from(
          document.querySelectorAll<HTMLInputElement>(sel),
        ).find((el) => el.getClientRects().length > 0)
        return checkbox ? !checkbox.disabled : false
      }, S.FAVORITE_FOLDER_CHECK),
    { timeout: 30_000, timeoutMsg: 'favorite write never settled' },
  )
}

/** `disabled` of the laid-out favorites refresh button; null when it is not on screen. */
async function refreshDisabled(): Promise<boolean | null> {
  return browser.execute((sel) => {
    const button = Array.from(document.querySelectorAll(sel)).find(
      (el) => el.getClientRects().length > 0,
    )
    return button ? (button as HTMLButtonElement).disabled : null
  }, S.FAVORITE_REFRESH)
}

/** Server-truth membership check: the Favorites page + Refresh shows (or not) the fixture row. */
async function fixtureRowOnServer(present: boolean): Promise<void> {
  await clickVisible(S.NAV_FAVORITE)
  await browser.waitUntil(
    async () => (await visibleCount(S.FAVORITE_ROW)) > 0,
    { timeout: 60_000, timeoutMsg: 'favorites page never listed a row' },
  )
  await clickVisible(S.FAVORITE_REFRESH)
  // The refresh button disables itself while the refetch is in flight; a
  // fast refetch may re-enable before the first poll, so only the settled
  // (enabled) state is awaited — the row wait below covers the rest.
  await browser.waitUntil(async () => (await refreshDisabled()) === false, {
    timeout: 30_000,
    timeoutMsg: 'favorites refresh never finished',
  })
  await browser.waitUntil(
    async () => (await visibleCount(FIXTURE_ROW)) === (present ? 1 : 0),
    {
      timeout: 30_000,
      timeoutMsg: `fixture row did not match server state (expected ${present ? 'present' : 'absent'})`,
    },
  )
}

/** Puts the loaded video into the default folder via the picker. */
async function addToDefaultFolder(): Promise<void> {
  await openPicker()
  if ((await defaultFolderChecked()) !== 'true') {
    await clickVisible(S.FAVORITE_FOLDER_CHECK)
    await browser.waitUntil(
      async () => (await defaultFolderChecked()) === 'true',
      {
        timeout: 30_000,
        timeoutMsg: 'default folder checkbox never got checked',
      },
    )
    await waitForWriteSettled()
  }
  await closePicker()
}

/** Whether the visible hero star is filled (favorited); null when no star is on screen. */
async function heroStarFilled(): Promise<boolean | null> {
  return browser.execute((sel) => {
    const btn = Array.from(document.querySelectorAll(sel)).find(
      (el) => el.getClientRects().length > 0,
    )
    return btn
      ? btn.querySelector('svg')?.getAttribute('fill') === 'currentColor'
      : null
  }, S.FAVORITE_BUTTON)
}

/** Opens the favorites page and waits until `row` is on screen. */
async function openFavoritesWithRow(row: string): Promise<void> {
  await clickVisible(S.NAV_FAVORITE)
  await browser.waitUntil(
    async () => (await visibleCount(S.FAVORITE_ROW)) > 0,
    { timeout: 60_000, timeoutMsg: 'favorites page never listed a row' },
  )
  await clickVisible(S.FAVORITE_REFRESH)
  await browser.waitUntil(async () => (await visibleCount(row)) > 0, {
    timeout: 60_000,
    timeoutMsg: 'video never showed up in the selected folder',
  })
}

/** Re-adds the fixture to the default folder when the run left it unfavorited. */
async function addFixtureIfAbsent(): Promise<void> {
  await openVideoByUrlEntry(FIXTURE_VIDEO_URL)
  await addToDefaultFolder()
}

/** Removes the fixture video if present; returns whether it was favorited. */
async function removeFixtureIfPresent(): Promise<boolean> {
  await clickVisible(S.NAV_FAVORITE)
  await browser.waitUntil(
    async () => (await visibleCount(S.FAVORITE_ROW)) > 0,
    { timeout: 60_000, timeoutMsg: 'favorites page never listed a row' },
  )
  if ((await visibleCount(FIXTURE_ROW)) === 0) return false
  await clickVisible(`${FIXTURE_ROW} ${S.FAVORITE_REMOVE}`)
  await confirmRemoval()
  return true
}

/** Confirms the pending removal dialog and waits for `row` to disappear. */
async function confirmRemoval(row = FIXTURE_ROW): Promise<void> {
  await browser.waitUntil(
    async () => (await visibleCount(S.BATCH_CONFIRM)) === 1,
    { timeout: 10_000, timeoutMsg: 'remove confirmation never opened' },
  )
  await clickVisible(S.BATCH_CONFIRM_ACTION)
  await browser.waitUntil(async () => (await visibleCount(row)) === 0, {
    timeout: 30_000,
    timeoutMsg: 'row survived the removal',
  })
}

describe('local real API: favorite add and remove', () => {
  let fixtureOriginallyFavorited = false

  before(async () => {
    await browser.maximizeWindow()
    await waitForMainUI()
    await dismissThemeOnboardingIfPresent()
    await stubPreviewPlayer()
    fixtureOriginallyFavorited = await removeFixtureIfPresent()
  })

  // Restore EXACTLY the fixture's original membership after every case so a
  // failure mid-test cannot leave a permanent favorite behind (or delete a
  // real one); restoration errors fail the hook on purpose.
  afterEach(async function restoreFixtureMembership() {
    if (fixtureOriginallyFavorited) {
      await addFixtureIfAbsent()
    } else {
      await removeFixtureIfPresent()
    }
  })

  it('carries a real avid on the home recommendations shelf', async () => {
    // Must run before any keyword search: the 動画検索 nav item returns to
    // the feature's last view, which only stays the popular feed until then.
    await clickVisible('[data-testid="nav-popular"]')
    await browser.waitUntil(async () => (await visibleCount(SHELF_CARD)) > 0, {
      timeout: 60_000,
      timeoutMsg: 'recommendations shelf never showed a card',
    })
    const aids = await browser.execute(
      (sel) =>
        Array.from(document.querySelectorAll(sel))
          .filter((el) => el.getClientRects().length > 0)
          .map((el) => Number(el.getAttribute('data-aid'))),
      SHELF_CARD,
    )
    expect(aids.length).to.be.greaterThan(0)
    expect(aids.every((aid) => aid > 0)).to.equal(true)
  })

  it('toggles the default folder from the video card and restores it', async () => {
    await openVideoByUrlEntry(FIXTURE_VIDEO_URL)
    await openPicker()

    const before = await defaultFolderChecked()
    expect(before).to.match(/^(true|false)$/)

    await clickVisible(S.FAVORITE_FOLDER_CHECK)
    await browser.waitUntil(
      async () => (await defaultFolderChecked()) !== before,
      {
        timeout: 30_000,
        timeoutMsg: 'folder checkbox never flipped',
      },
    )
    await waitForWriteSettled()
    // Server-truth check before reversing the toggle.
    await fixtureRowOnServer(before === 'false')
    await saveScreenshot('favorites-add-remove', '01-toggled')

    await openVideoByUrlEntry(FIXTURE_VIDEO_URL)
    await openPicker()
    await clickVisible(S.FAVORITE_FOLDER_CHECK)
    await browser.waitUntil(
      async () => (await defaultFolderChecked()) === before,
      {
        timeout: 30_000,
        timeoutMsg: 'folder checkbox never flipped back',
      },
    )
    await waitForWriteSettled()
    await fixtureRowOnServer(before === 'true')
    await saveScreenshot('favorites-add-remove', '02-restored')
    await closePicker()
  })

  it('shows the preview favorite button as favorited and disabled when already favorited', async () => {
    // The afterEach hook leaves the app on the Favorites page; load the
    // (unfavorited) fixture on the URL page, favorite it through the hero
    // picker, and the preview must then open in the favorited state.
    await openVideoByUrlEntry(FIXTURE_VIDEO_URL)
    await addToDefaultFolder()
    await clickVisible('[data-testid="nav-popular"]')
    await submitKeywordSearch(FIXTURE_BVID)
    await browser.waitUntil(
      async () => (await visibleCount(FIXTURE_CARD)) > 0,
      {
        timeout: 60_000,
        timeoutMsg: 'fixture video never showed up in the search results',
      },
    )
    await browser.waitUntil(
      async () => (await visibleCount(FIXTURE_CARD_STAR)) === 1,
      { timeout: 30_000, timeoutMsg: 'favorited card never showed its star' },
    )

    await clickVisible(`${FIXTURE_CARD} [data-testid="card-preview"]`)
    await browser.waitUntil(
      async () => (await visibleCount(S.DIALOG_CONTENT)) === 1,
      { timeout: 15_000, timeoutMsg: 'preview dialog never opened' },
    )
    await browser.waitUntil(
      async () => (await visibleCount(S.FAVORITE_ADD)) > 0,
      { timeout: 30_000, timeoutMsg: 'favorite button never appeared' },
    )
    expect(await favoriteAddState()).to.deep.equal({
      pressed: 'true',
      disabled: true,
    })
    await saveScreenshot('favorites-add-remove', '02b-preview-disabled')
    await clickVisible(S.DIALOG_CLOSE)
    await browser.waitUntil(
      async () => (await visibleCount(S.DIALOG_CONTENT)) === 0,
      { timeout: 15_000, timeoutMsg: 'preview dialog never closed' },
    )

    // Restore the unfavorited fixture for the following cases.
    await openVideoByUrlEntry(FIXTURE_VIDEO_URL)
    await openPicker()
    expect(await defaultFolderChecked()).to.equal('true')
    await clickVisible(S.FAVORITE_FOLDER_CHECK)
    await browser.waitUntil(
      async () => (await defaultFolderChecked()) === 'false',
      {
        timeout: 30_000,
        timeoutMsg: 'default folder checkbox never cleared',
      },
    )
    await closePicker()
  })

  it('adds a video from the preview dialog and marks it on the results card', async () => {
    await clickVisible('[data-testid="nav-popular"]')
    await submitKeywordSearch(FIXTURE_BVID)
    await browser.waitUntil(
      async () => (await visibleCount(FIXTURE_CARD)) > 0,
      {
        timeout: 60_000,
        timeoutMsg: 'fixture video never showed up in the search results',
      },
    )
    expect(await visibleCount(FIXTURE_CARD_STAR)).to.equal(0)

    await clickVisible(`${FIXTURE_CARD} [data-testid="card-preview"]`)
    await browser.waitUntil(
      async () => (await visibleCount(S.DIALOG_CONTENT)) === 1,
      { timeout: 15_000, timeoutMsg: 'preview dialog never opened' },
    )
    await browser.waitUntil(
      async () => (await visibleCount(S.FAVORITE_ADD)) > 0,
      { timeout: 30_000, timeoutMsg: 'favorite button never appeared' },
    )
    expect(await favoriteAddState()).to.deep.equal({
      pressed: 'false',
      disabled: false,
    })
    await clickVisible(S.FAVORITE_ADD)
    await browser.waitUntil(
      async () => {
        const state = await favoriteAddState()
        return state?.pressed === 'true' && state.disabled
      },
      {
        timeout: 30_000,
        timeoutMsg: 'favorite button never switched to favorited',
      },
    )
    await saveScreenshot('favorites-add-remove', '03-preview-favorited')
    const previewCommands = await browser.execute(() => {
      const w: unknown = window
      const list =
        typeof w === 'object' && w !== null && '__e2ePreviewCommands' in w
          ? w.__e2ePreviewCommands
          : []
      return Array.isArray(list) ? list : []
    })
    expect(previewCommands[0]).to.equal('open_preview_player')
    await clickVisible(S.DIALOG_CLOSE)
    await browser.waitUntil(
      async () => (await visibleCount(S.DIALOG_CONTENT)) === 0,
      { timeout: 15_000, timeoutMsg: 'preview dialog never closed' },
    )
    await clickVisible('[data-testid="nav-popular"]')
    await browser.waitUntil(
      async () => (await visibleCount(FIXTURE_CARD_STAR)) === 1,
      { timeout: 30_000, timeoutMsg: 'favorited card never showed its star' },
    )
    await saveScreenshot('favorites-add-remove', '03-card-starred')

    await openFavoritesWithRow(FIXTURE_ROW)
    await clickVisible(`${FIXTURE_ROW} ${S.THUMB_PREVIEW}`)
    await browser.waitUntil(
      async () => (await visibleCount(S.DIALOG_CONTENT)) === 1,
      {
        timeout: 15_000,
        timeoutMsg: `preview dialog (${S.DIALOG_CONTENT}) never opened from favorite row`,
      },
    )
    await saveScreenshot('favorites-add-remove', '03b-favorite-row-preview')
    await clickVisible(S.DIALOG_CLOSE)
    await browser.waitUntil(
      async () => (await visibleCount(S.DIALOG_CONTENT)) === 0,
      {
        timeout: 15_000,
        timeoutMsg: `preview dialog (${S.DIALOG_CONTENT}) never closed after favorite row preview`,
      },
    )
    await clickVisible(`${FIXTURE_ROW} ${S.FAVORITE_REMOVE}`)
    await confirmRemoval()
    await saveScreenshot('favorites-add-remove', '04-row-removed')

    await clickVisible('[data-testid="nav-popular"]')
    await browser.waitUntil(
      async () => (await visibleCount(FIXTURE_CARD_STAR)) === 0,
      { timeout: 30_000, timeoutMsg: 'removed video kept its card star' },
    )
    await saveScreenshot('favorites-add-remove', '05-card-star-cleared')

    await openVideoByUrlEntry(FIXTURE_VIDEO_URL)
    await browser.waitUntil(async () => (await heroStarFilled()) === false, {
      timeout: 30_000,
      timeoutMsg:
        'hero star still showed favorited after the favorites-page removal',
    })
    await saveScreenshot('favorites-add-remove', '06-hero-star-cleared')
  })

  it('removes a video through the batch bar', async () => {
    await openVideoByUrlEntry(FIXTURE_VIDEO_URL)
    await addToDefaultFolder()
    await openFavoritesWithRow(FIXTURE_ROW)

    await clickVisible(`${FIXTURE_ROW} ${S.BATCH_SELECT}`)
    await browser.waitUntil(
      async () => (await visibleCount(S.BATCH_BAR)) === 1,
      {
        timeout: 10_000,
        timeoutMsg: 'selecting the row never opened the batch bar',
      },
    )
    await clickVisible(S.BATCH_REMOVE_FAVORITES)
    await confirmRemoval()
    await browser.waitUntil(
      async () => (await visibleCount(S.BATCH_BAR)) === 0,
      {
        timeout: 10_000,
        timeoutMsg: 'batch bar stayed open after the removal',
      },
    )
    await saveScreenshot('favorites-add-remove', '07-batch-removed')
  })
})
