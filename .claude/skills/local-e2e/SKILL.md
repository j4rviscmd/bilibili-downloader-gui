---
name: local-e2e
description: Use when adding or fixing local-real E2E specs (e2e-tests/local/*.local.e2e.ts) after implementing a user-facing change, or when a local E2E spec fails — running, selectors, waiting, cleanup, and failure diagnosis in this repository.
---

# Local E2E specs (`e2e-tests/local/`)

These specs drive the real Tauri app against the live Bilibili API with the
developer's real Firefox cookies and ffmpeg. They never run in CI
(`wdio.conf.ts` is the fixture CI E2E; `wdio.local.conf.ts` runs `local/`),
so green CI proves nothing about them — `npm run test:local` is the gate.

## Running

- One-time setup: `npm ci` at the repo root, `npm ci` in `e2e-tests/`
  (its own package; the root install does not cover it), and
  `cargo install tauri-webdriver --locked --force` so `tauri-webdriver`
  is on `PATH`.
- Build the debug binary first: `cd src-tauri && cargo build`. The dev
  profile talks to the Vite dev server (port 1420).
- One spec (fastest loop): `npm run test:local -- --spec
local/<name>.local.e2e.ts` from the repo root.
- Whole suite: `npm run test:local` from the repo root (~6–7 min).
- Preconditions: Firefox logged in to Bilibili, no running app instance,
  ports 1420 (Vite), 4444 (tauri-webdriver), 4445 (app webdriver bridge)
  free. The config fails fast, backs up and restores `settings.json` /
  `login_state.json`, and wipes the shared E2E download directory.
- Settings and history: `tauriInvoke('get_settings')`,
  `tauriInvoke('patch_settings', { patch })`, `get_history` /
  `remove_history_entry`; downloads run inside `setupDownloadEnv()` /
  `teardownDownloadEnv(env)` (helpers in
  `e2e-tests/helpers/app.helpers.ts`). Teardown is best-effort and has two
  limits: an unset `dlOutputPath` cannot be restored through
  `patch_settings` (a `null` patch is rejected), and history has no
  run-level backup — teardown removes the entries the spec created but
  cannot bring back an original the 10,000-entry cap evicted. The config
  restores `settings.json` / `login_state.json` at run scope; back up
  `history.json` beside them before a download-heavy run if your history
  matters.
- Every spec's `before` calls `waitForMainUI()` and then
  `dismissThemeOnboardingIfPresent()`, so self-contained specs also pass
  standalone. `onPrepare` seeds the pre-preset theme user, so the theme
  onboarding dialog opens on every fresh launch and its overlay blocks real
  WebDriver clicks (`element.click()`); before every spec dismissed it
  itself, the suite only worked because `00-theme-onboarding` ran first. The
  exceptions are the specs that test that flow itself: `00-first-run`,
  `00-theme-onboarding` and `01-theme-onboarding-restart`.
- The `zz-*` record/restart pairs are not self-contained: the restart spec
  checks the state the record spec saved, and `onPrepare` reseeds settings
  (`fontFamily` back to `'default'`) on every run, so running the restart
  spec alone fails on its premise. Run the pair in order or use
  `npm run test:local`.

## Route changes are transitions

`navigate()` / `setSearchParams()` in the declarative router commit through
`React.startTransition`, so the location changes a few frames LATER than the
click — under full-suite load that window grows past 40 ms. Two failure
shapes seen 2026-12-29:

- `browser.getUrl()` right after the click still reports the old route
  (`expect(getUrl()).to.include('/search?url=')` failed while the app was
  mid-transition). Poll with
  `browser.waitUntil(async () => (await getUrl()).includes(...))` — the
  promise needs awaiting — instead of asserting once.
- The destination page's DOM is mounted even while hidden (display:none),
  so `waitForExist` passes against the hidden copy. Acting on it before the
  transition commits resolves `setSearchParams({})` against the OLD pathname
  (`/downloads`), pushing the app back to the page it just left — the × close
  after a sidebar "URL取得" click snapped the app to `/downloads`. After any
  click that changes the route, wait for the destination page to be shown
  (`waitForDisplayed` on one of its elements) before interacting; a
  `getUrl()` wait only proves the URL changed, so use it for URL assertions,
  not as readiness proof.

The `afterTest` hook prints `[e2e-local] failure url: <webview url>` and
saves `e2e-tests/screenshots/failures/<spec>-<test>.png`; check which route
the app ended on before suspecting the page logic.

## Dialogs and settings patches

- Native dialogs cannot be driven over WebDriver: answer the dialog plugin's
  commands at the IPC transport with `stubFileDialogs(openPath, savePath)`
  from `helpers/app.helpers.ts` (overrides `window.fetch` for the whole
  session, so call it once in the spec's `before`; `open` returns the given
  path and `save` the given path). Used by `delogo.local.e2e.ts` and
  `subtitle-export.local.e2e.ts`.
- `setupDownloadEnv()` patches `dlOutputPath` in the backend settings file,
  not in the running app's store. A page that reads
  `settings.dlOutputPath` from the store keeps the old value until its own
  settings re-read; either pick the E2E folder through the page's folder
  picker (the dialog stub returns it) or wait for a settings refresh.

## Selectors

- Structural selectors only (`data-testid`, ids, `data-status`). The run
  shares the developer's real `settings.json`, so the UI language is
  arbitrary — never match localized text or localized `aria-label` text.
  Add a `data-testid` to the product when a flow has none.
- Pages stay mounted when hidden (`display: none`): count only laid-out
  nodes, as `visibleCount(selector)` does (`getClientRects().length > 0`).
- Radix DropdownMenu items (quality/audio controls in the playlist spec)
  carry no testids; `playlist.local.e2e.ts` clicks them by the option
  constant (`openMenu` / `pickMenuItem`). Prefer a `data-testid` for new
  menus.
- Radix Select and popovers render in a portal. The working sequence is
  in `toast-position.local.e2e.ts` (constants and `waitForFocus` live
  there): focus the trigger, `ArrowDown` opens the list, wait for the
  option to exist and for Radix to move focus to the selected item
  (`[data-slot="select-item"][data-highlighted]`), then focus the target
  option, wait for its `data-highlighted`, and press `Enter`:
  ```ts
  await browser.execute((s: string) => {
    ;(document.querySelector(s) as HTMLElement | null)?.focus()
  }, POSITION_SELECT)
  await browser.keys('ArrowDown')
  await (await browser.$(TOP_LEFT_OPTION)).waitForExist({ timeout: 5_000 })
  await waitForFocus('[data-slot="select-item"][data-highlighted]')
  await browser.execute((s: string) => {
    ;(document.querySelector(s) as HTMLElement | null)?.focus()
  }, TOP_LEFT_OPTION)
  await waitForFocus(TOP_LEFT_OPTION)
  await browser.keys('Enter')
  ```

## Waiting — the usual failure source

Wait for the goal state, not for a means:

- Never wait on "button becomes enabled" alone. Buttons are disabled when
  they have nothing to do or a background step runs: cancel-all is
  `disabled={!summary.hasActive || summary.isMerging}`
  (`src/pages/downloads/index.tsx`), clear-finished is
  `disabled={!hasSettled}` (Redux state). Poll the goal state and click the
  affordance inside the same poll, only while it is enabled — one loop
  instead of "wait, then click" (two round trips can let the button turn
  disabled in between):
  ```ts
  await browser.waitUntil(
    async () => {
      if ((await visibleCount(S.QUEUE_BOTTOM_BAR)) === 0) return true
      await clickIfEnabled(S.QUEUE_CLEAR_FINISHED)
      return false
    },
    { timeout: 30_000, timeoutMsg: 'clear-finished never became enabled' },
  )
  ```
  `visibleCount` and `clickIfEnabled` (an atomic find + `disabled` check +
  `click()` in one `browser.execute`) are local helpers, not shared
  exports: `list-batch-queue.local.e2e.ts` defines them and imports `S`
  from `e2e-tests/helpers/selectors.ts`. Copy the helper definitions from
  that spec.
- A one-shot snapshot right after an action is not a wait. Reading
  `visibleCount(rows) > 0` once right after cancelling 70 queued rows
  returned 0 for a moment and skipped Clear finished, leaving the queue
  non-empty. Replace such checks with a `waitUntil` on the end state.
- Animations delay layout, not only paint. `AnimatedSection` collapses with
  a 350 ms spring: the queue bottom bar stays in layout ~350–400 ms after
  Clear finished. Wait until the node unmounts (`visibleCount(bar) === 0`)
  before asserting absence or moving to the next test. Toasts take 0.5 s to
  appear fully.
- Prefer a state wait over a fixed `pause`. Some existing specs pause
  briefly around menu open/close or for a screenshot to settle; keep new
  pauses to animation or screenshot timing only.
- Settings-page toggles: wait for each click to persist (`get_settings`)
  before clicking the next. The page re-reads `settings.json` whenever it
  becomes visible (`src/pages/settings/index.tsx`), and a late re-read used
  to land between rapid clicks and drop the earlier toggles from the
  store. `page-visibility.local.e2e.ts` waits the `disabledPages` list
  after every click; the store-side guard is in
  `src/features/settings/useSettings.ts`.
- Never `pause` and then assert a state you are waiting _for_. Wait for it
  (`waitUntil` until the count, position or status equals the expected
  value), then assert only what the wait cannot express. Right before an
  assertion, a fixed `pause` is correct only for a "stays open / stays
  absent" check (a longer pause makes the test stricter).
- Always pass a `timeoutMsg` that names the condition and the selector.
  Timeouts are a safety net: if a longer timeout would fix it, the
  condition is wrong.
- Keyboard chords: WebKit's WebDriver drops the modifier from
  `browser.keys(['Control', 'Enter'])` (the keydown arrives with
  `ctrlKey: false`), so a `ctrlKey`-dependent shortcut never fires and a
  focused Radix trigger opens on the plain Enter. Dispatch a synthetic
  `KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true,
cancelable: true })` on the focused element or window, as
  `playlist.local.e2e.ts` (`pressDownloadChord`) and `parts-list.local.e2e.ts`
  do.
- Playlist selection survives reopening the same playlist: the first load
  selects every video by default, but after a test clears it, reopening
  the same collection keeps it empty. Do not assert
  `waitForBar(total, total)` after re-opening the same collection, and do
  not expect navigating away and back to reset it (the page stays mounted
  and the reset guard skips the same playlist key); set the selection the
  test needs explicitly with the row / select-all controls.

## Real data and the API

- Fixtures hit the live API. Counts drift (a series gains parts, a title
  changes, a search returns 0). Derive preconditions from live data
  (`get_history`, `get_settings`) and update the fixture constants when
  they drift instead of hard-coding totals.
- Bilibili risk control answers HTTP 412 / API `-412` under bursts; the
  unsigned `/x/web-interface/view` endpoint always returns 412 without
  cookies. Keep API calls per spec minimal. A 30–60 s wait timing out is
  often the API, not the UI.

## Cleanup

- Every test ends with the queue idle (`pending`/`running`/`cancelling`
  gone), Clear finished clicked, and the bottom bar unmounted;
  `afterEach` / `after` restores settings, history and login state.
- Never swallow a cleanup error (`.catch(() => undefined)` on the
  `afterEach` cleanup): the leaked queue or settings fail the _next_ test
  with an unrelated message and the real cause goes unreported. Let the
  hook fail — Mocha reports the hook failure and skips the remaining tests
  of that spec, so read the hook error first. A best-effort
  `patch_settings` restore in `after` is fine: the config restores
  `settings.json` from its backup.
- Screenshots go through `saveScreenshot(category, name)` into
  `e2e-tests/screenshots/<category>/` (gitignored).

## Diagnosing a failure

- Logs: `e2e-tests/.logs/wdio-local-*.log` (newest 5 kept, written by
  `helpers/runLog.ts` from `wdio.local.conf.ts`). Read the file, not only
  the terminal: buffers keep just the tail.
- Find `FAILED in undefined - file:///...` and the reporter block
  (`✖ <test>`, the error, the line). Then rebuild the sequence from the
  timestamps around it (`[0-NN] ... COMMAND` / `RESULT` lines) to see
  which wait, selector or state was in play.
- Decide whether the spec or the product is wrong. A test asserting
  absence inside an animation window, or waiting on an affordance that
  legitimately never enables, is a spec bug: fix the wait, not the
  product. A spec leaking queue or settings state into the next test is a
  cleanup bug.
