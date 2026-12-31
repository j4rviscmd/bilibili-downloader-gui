# AGENTS.md

Essential rules for AI coding agents working in this repository. For
architecture, code style, and branch/commit conventions, see
CONTRIBUTING.md.

## Commands

| Command               | Purpose                      |
| --------------------- | ---------------------------- |
| `npm run tauri dev`   | Launch Tauri app (HMR)       |
| `npm run dev`         | Frontend only (Vite)         |
| `npm run build`       | Type-check + build           |
| `npm run typecheck`   | TypeScript type check        |
| `npm run lint`        | ESLint                       |
| `npm run test`        | Run Vitest                   |
| `npm run test:local`  | Local-real E2E, real cookies |
| `npm run tauri build` | Build distributable binaries |
| `cargo build` / `fmt` | Rust (run in `src-tauri/`)   |

## Required Rules

### shadcn/ui

**IMPORTANT**: Never create component files by hand. Always install via:

```bash
npx shadcn@latest add <component>
```

### i18n (Internationalization)

- All user-facing text must go through `react-i18next`
- Translation key naming: `{feature}.{description}` (e.g.,
  `video.video_not_found`)
- **IMPORTANT**: When adding or changing a key in any language file,
  apply the same change to **all 6 languages
  (`en`/`ja`/`zh`/`ko`/`es`/`fr`)**. Adding to only some languages causes
  runtime errors. Enforced automatically by
  `src/i18n/locales.test.ts` (full key-set parity vs `en.json`, reports
  exact missing/extra keys per language) — run `npm test` to verify.

- Map backend `ERR::*` error codes to translation keys (e.g.,
  `ERR::VIDEO_NOT_FOUND` → `video.video_not_found`)

### Tauri Commands (Frontend ↔ Backend)

- The Rust command name must match the string passed to `invoke()` on
  the TS side (snake_case)
- New commands must be registered in the `invoke_handler`
  (`generate_handler!`) in `src-tauri/src/lib.rs`
- Gate dev-only features behind `#[cfg(debug_assertions)]`

### Prefer Tauri APIs over Web/DOM APIs

When checking app or OS state, use the Tauri APIs
(`@tauri-apps/api/window`, `@tauri-apps/plugin-os`, etc.) instead of
HTML/DOM properties or browser APIs (`document.hasFocus()`,
`document.visibilityState`, `navigator.*`). This covers window focus,
visibility, minimized/maximized, theme, platform/architecture, monitors, and
similar state — not only focus. Tauri APIs read the real OS state; if a query
needs a permission, add it to `src-tauri/capabilities/default.json` (most
window queries are already covered by `core:default`).

### Persistent User Preferences

- **Do not use `localStorage` / webview storage for user preferences.**
  The canonical store is the Rust-managed `settings.json`: add a
  serde-defaulted field to `Settings` (`src-tauri/src/models/settings.rs`
  - the TS `Settings` interface), read it from the settings Redux slice,
    and persist via `patch_settings` (field patches only — issue #563)

### Theme Presets

- `src/styles/theme-presets.css` and `src/features/settings/themePresets.ts`
  are **generated** from `scripts/tweakcn-theme-presets.ts` (vendored
  verbatim from tweakcn). After changing `src/styles/index.css`,
  `scripts/generate-theme-presets.mjs`, or the vendored definitions, run
  `node scripts/generate-theme-presets.mjs` — a unit test fails when the
  checked-in output is out of sync. Never hand-edit the three files above.

### Tauri API Mock (tests)

```typescript
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
```

### Tooltips for Ambiguous / Disabled Controls

**Proactively add tooltips where the user may be confused (disabled
buttons, state-dependent restrictions, non-obvious behavior). Explain
_why_, not just _what_.**

- Use `@/shared/animate-ui/radix/tooltip` (`Tooltip` / `TooltipTrigger` /
  `TooltipContent`). `TooltipProvider` may be omitted when an ancestor
  already provides it (e.g. the downloads page toolbar)
- **Disabled buttons**: native `title` won't fire because
  `pointer-events: none` blocks hover. Wrap with
  `<TooltipTrigger asChild><span><Button disabled>…</Button></span></TooltipTrigger>`
  so the wrapper receives the hover
- Tooltip text must be **i18n**-ized across all 6 languages; key naming
  follows `{feature}.{description}`
- Render `TooltipContent` only when the reason applies (conditional), not
  always-on

### Text Selection

The root styles set `user-select: none` so app chrome behaves like native UI.
Text that users may want to copy must opt back in with the Tailwind
`select-text` utility (`-webkit-user-select: text` + `user-select: text`):

- video/entry titles and URLs, IDs
- page titles/descriptions and setting labels with their descriptions
  (the shared `Label` carries `select-none`, so pass `className="select-text"`)
- file paths (input/output, filenames)
- error and diagnostic details (including raw backend messages)
- release notes / changelog markdown
- version, OS, architecture and similar diagnostic values

Leave interactive chrome (buttons, menus, navigation, tooltips)
non-selectable, and skip text inside a whole-card/row action button where
drag-selection fights the click. Toasts stay `select-none` by design — each
toast has a Copy button. When adding new UI with copyable text, add
`select-text` to that element. When a tooltip is the only place showing
text worth copying (the masked AppBar user name), put a Copy button inside
the tooltip instead of making it selectable.

### Unit Tests

**Every new or changed testable logic ships with unit tests** — keep the
suite growing with the codebase. The only exemption is thin
AppHandle-coupled glue (command wrappers, plugin registration); extract
the real logic into pure functions or test seams and test those:

- Rust: `with_path`-style constructors or `*_in_dir` functions let the
  logic run against `tempfile::tempdir()` without an `AppHandle`
  (see `HistoryStore::with_path`, `cleanup_temp_files_in_dir`)
- Frontend: use the global `mockInvoke` + `renderHookWithStore` /
  `renderWithProviders` conventions (`src/test/test-utils.tsx`); do not
  add per-file `vi.mock('@tauri-apps/api/core')`
- Run `npm test` and `cargo test` before handing over for verification

### Local E2E (user-facing flows)

**Every new or changed user-facing flow also ships with a case in
`e2e-tests/local/`** — a new page, tool, dialog, or changed interaction
gets a `.local.e2e.ts` spec (or an addition to an existing one) in the
same change. Unit tests do not discharge this: the local suite is where
a flow runs in the real app (Tauri + ffmpeg + OS webview) against real
inputs — the fixture-backed CI E2E covers the download flow only.
Write the spec while implementing, and name it in the hand-off report
(or state why none applies, e.g. a pure refactor). Native file dialogs
cannot be driven over WebDriver — answer the dialog plugin's commands at
the IPC transport instead (see `delogo.local.e2e.ts`), rather than
skipping the flow. How to run, wait, clean up and debug these specs:
`.claude/skills/local-e2e/SKILL.md`. Whenever fixing or adding a spec
uncovers a new cause of flakiness, a wait pattern, or a diagnostic rule,
write it into that skill in the same change — do not wait to be asked.

### External Processes (Windows Console Window)

Every `Command::new` / `AsyncCommand::new` spawn **must set
`CREATE_NO_WINDOW`** — follow the existing pattern in
`src-tauri/src/handlers/` (e.g. `gif.rs`). Without it a console window
pops up on Windows release builds only; dev builds and Ubuntu CI cannot
catch this.

### Code Comments

**Write all code comments in English.** This includes inline `//`
comments, JSDoc/docstring descriptions, and WHY/CAUTION/CONSTRAINT tags.
Existing Japanese comments may remain, but never add new Japanese
comments.

### Screenshots & Captured Media

**When capturing app screenshots, demo videos, or thumbnails for repo
assets (e.g. `docs/public/`), feature only videos uploaded by bilibili
itself** — company-operated accounts such as 哔哩哔哩拜年纪 or
哔哩哔哩纪录片. Note: bilibili-_verified_ (公認) third-party uploader
accounts do NOT qualify; the uploader must be bilibili's own account.
This keeps third-party user content (and its copyright/moral risks) out
of marketing assets.

## CI & E2E Workflows

- **CI** (`.github/workflows/ci.yml`) runs on Ubuntu and is aggregated
into the **required** `ci-status` status check. The `coverage` job
(nightly cargo-llvm-cov, runs when `src-tauri/` changed) IS part of
ci-status: its `--fail-under-lines` ratchet fails the PR on a coverage
regression (only the codecov upload inside is report-only).
<!-- Why: pull_request-only trigger because post-merge push runs cost
     ~60min of runner time per merge and never caught a failure the PR
     run had missed (user decision 2026-09-11) — merged commits on main
     are not re-validated by this workflow -->
- **Release-please PRs** (`release-please--branches--main`): their
  workflow runs never instantiate jobs (observed: `action_required`, or
  instant platform-level failure with zero jobs — the red X on every
  release PR), so the required checks never report on them. Every
  ci/e2e/gitleaks/codeql job still carries a `github.head_ref` guard:
  if a pending run is ever approved (or the trigger actor changes), all
  jobs skip and `ci-status` passes instead of re-validating version
  bumps + CHANGELOG already validated on the feature PRs.
- **reviewdog** posts eslint/clippy findings as PR inline comments and
  formatter fixes as suggested changes (one-click apply). ci.yml runs
  on pull_request only (no push-to-main trigger). Local hooks live in
  `.githooks/` (activated by the `prepare` npm script): pre-commit
  formats staged files, pre-push rejects direct pushes to `main`.
- **gitleaks** (`.github/workflows/gitleaks.yml`) scans for leaked
  secrets: PR events scan the PR commits (the pre-merge gate), and a
  daily scheduled run scans the full git history — no push trigger
  (user decision 2026-10-08, mirroring the ci.yml pull_request-only
  policy; direct pushes to main rely on the daily scan). Its
  `Secret Scan` check is separate from `ci-status` and must be kept
  **required** in the main branch ruleset. Reviewed false-positive
  baselines live in `.gitleaksignore` — extend it only after
  confirming a finding is a dummy/test value, never for a real secret.
- **CodeQL** (`.github/workflows/codeql.yml`) statically analyzes
  JavaScript/TypeScript, Actions, and Rust (build-mode: none) for
  vulnerability patterns. Advanced setup because default setup does
  not support Rust. Its checks are **required** in the main branch
  ruleset: the three `Analyze (...)` checks fail on analysis/
  configuration errors, and the `CodeQL` code-scanning-results check
  fails on alerts of severity error/critical/high (GitHub default;
  lower-severity alerts are triaged in the Security tab — alert
  history so far is warning-level only).
- **Path-gated jobs**: ci.yml, codeql.yml and e2e.yml classify the PR's
  changed paths in a `changes` job (`.github/actions/changed-paths`) and
  skip unrelated heavy jobs with a job-level `if:`. Rust jobs (ci.yml:
  Rust Test / Rust Clippy / Rust Format / Coverage) and CodeQL
  `Analyze (rust)` run only when `src-tauri/` changed. Frontend jobs
  (Lint / Frontend Build / Test), CodeQL `Analyze (javascript-typescript)`
  and E2E run only when something outside `docs/`, `.github/` and `*.md`
  changed, or when a `.ts`/`.tsx`/`.js`/`.mjs` file under `docs/` changed
  (root tests import `docs/src/lib` and `docs/scripts`). Renames count as
  both the old and the new path (`--no-renames`). Format, Docs Format,
  gitleaks, `PR Title` and CodeQL `Analyze (actions)` always run. A
  workflow-level `paths:` filter is
  deliberately not used: a skipped workflow leaves its required checks
  pending and blocks merging, while a skipped job reports success
  (GitHub docs, "Handling skipped but required checks"). When the
  `changes` job fails, the required checks fail instead of skipping.
  A change to a workflow file itself or to `.github/actions/changed-paths`
  forces every group on for that workflow.
- **Socket Security** (GitHub App — no workflow files) scans dependency
  manifest changes on PRs for supply-chain attacks (known malware,
  typosquats, obfuscated code) across npm and Cargo. Analyzes package
  manifests only, never source code; free for public repos. Its
  `Socket Security: Pull Request Alerts` check is a **required** status
  check (since 2026-09-29, after a zero-noise observation week — see
  #740); known malware fails it. Renovate bump PRs are scanned on
  purpose: a compromised new version of an existing dependency is a
  real attack vector. Renovate is a ruleset bypass actor, but its
  automerge only merges green branches, so a failing Socket check
  stalls the bump for human review.
- **PR Title** (`.github/workflows/pr-title.yml`) validates that the PR
  title starts with a Conventional Commits type (`feat`, `fix`, `perf`,
  `revert`, `docs`, `style`, `refactor`, `test`, `chore`, `ci`; scope
  optional), because squash merges use the title as the commit message
  and release-please keys on its type. Its `PR Title` check is
  **required**; it also re-runs on `edited`, so a title fix alone
  clears it.
- **E2E Tests** (`.github/workflows/e2e.yml`) run in a macOS +
  Windows matrix and are **NOT a required** status check. They run
  only when the PR changes files outside `docs/`, `.github/` and `*.md`
  or a `.ts`/`.tsx`/`.js`/`.mjs` file under `docs/` (see Path-gated
  jobs).
- When monitoring CI (e.g. during `worktree-finish`), do **not** wait
  for the E2E workflow to finish — all required checks passing
  (`ci-status`, `Secret Scan`, `PR Title`, CodeQL `Analyze (...)` +
  `CodeQL`, and `Socket Security: Pull Request Alerts`) is sufficient
  to treat CI as green. Treat E2E as informational (screenshots are
  still useful for visual review).
- **stale** (`.github/workflows/stale.yml`) auto-closes inactive issues:
  after 60 days without activity an issue is marked `stale` with a
  warning comment; 14 more days without activity closes it as not
  planned. Any comment or edit removes the `stale` label and restarts
  the clock. Exempt: the `pinned` or `security` labels, or any issue
  with an assignee. PRs are never touched (`days-before-pr-stale`/
  `days-before-pr-close` are `-1`).

## Releases (release-please)

Automated by release-please (`release-please-config.json` +
`.release-please-manifest.json`; the canonical version lives in
`src-tauri/tauri.conf.json`, and the manifest holds the last-released
version — both are maintained by release-please, never edit by hand):

- Merging `feat:`/`fix:` to main opens a `chore(main): release X.Y.Z`
  PR as a draft (`draft-pull-request` in the config — mark it ready
  for review before merging). Merging that PR publishes
  automatically: draft release + eager
  git tag (the release-please job creates the tag before release-please
  runs — release-please anchors on the tag matching the manifest
  version exactly and ignores tagless drafts, so a deferred tag made
  every release-merge run open an inflated full-history release PR) →
  platform build matrix → finalize job (assembles the updater
  `latest.json` once — matrix jobs never write it, avoiding the
  per-job merge race — uploads fixed-name assets, publishes the draft
  — reusing the eager tag — then rewrites notes with GitHub-generated
  ones, excluding non-release-triggering PR types: the in-app update
  dialog renders the release body, so only user-facing changes appear).
  Each `publish-tauri` matrix job also attests its bundles via
  `actions/attest-build-provenance` and uploads the resulting
  `*.intoto.jsonl` provenance to the release (Scorecard
  Signed-Releases, #1018).
- Release-triggering commit types are `feat:`, `fix:`, `perf:`, and
  `revert:`. Changes with no end-user impact (dev-only code, CI,
  tooling, docs) must use a non-triggering type (`chore:`, `style:`,
  `test:`, `docs:`, `refactor:`, `ci:`). PRs are squash-merged with
  the PR title as the commit message, so the title must carry the
  type (enforced by the required `PR Title` check).
- The release PR's `synchronize` pushes (github-actions[bot]) DO
  create PR workflow runs, but those runs never instantiate jobs (they
  sit `action_required` or fail at the platform level with zero jobs),
  so the required checks never report on the release PR — it must be
  merged with an admin override despite the required status checks.
  The per-job `github.head_ref` guards (see CI section) keep an
  approved/instantiated run cheap: every job skips and `ci-status`
  goes green.
- **macOS signing**: `publish-tauri` signs bundles with a self-signed
  certificate (`MACOS_SIGNING_CERTIFICATE` / `MACOS_SIGNING_CERTIFICATE_PASSWORD`
  → temporary keychain → `APPLE_SIGNING_IDENTITY`, overriding the ad-hoc
  `"-"` in `tauri.conf.json`, kept as the local-build fallback). Its
  designated requirement is stable across builds, so TCC grants (e.g.
  Downloads folder access) survive updates (#985) — ad-hoc signing
  re-keyed them to a per-build cdhash and re-prompted every update. A
  post-build step fails the job on a cdhash-based signature. Never set
  `APPLE_CERTIFICATE` (Tauri's import rejects non-Apple certificate
  names); see CONTRIBUTING.md → macOS Release Signing. A Firefox-data TCC
  record left by an ad-hoc build keeps the System Settings toggle from
  re-granting, so the first `AccessDenied` cookie read clears it once
  (`tccutil reset`, recorded in `firefoxPermissionResetDone`).
- Never bump versions or create release tags/releases by hand.
- Publish failure recovery: "Re-run failed jobs" only works when
  release-please itself failed (no draft yet), or when only
  `finalize-release` failed with the matrix green (finalize is
  self-contained and idempotent). Otherwise run the workflow manually
  (`workflow_dispatch`; the tag input defaults to the
  `tauri.conf.json` version) — jobs are idempotent and re-upload
  assets to the existing release. Recover an older release by passing
  the `tag` input explicitly. Recover a dangling draft promptly —
  until finalize publishes it, the release never ships. (Since the
  eager-tag change a lingering draft no longer distorts release-please
  — the draft carries its tag.)

## Pre-verification Checklist

- Use `@hypothesi/tauri-mcp-server` to retrieve logs and HTML elements
- When asked to check app logs (e.g. after user verification), grep
  `~/Library/Application Support/com.bilibili-downloader-gui.app/logs/app.log`
  — both backend `[BE]` and frontend `[FE]` logs land there (plugin-log
  Folder target captures webview logs too). Dev (`npm run tauri dev`)
  and release builds share this path (same bundle identifier). The
  tauri-mcp `console` capture may lag or belong to a stale app instance
- Before user verification, check the following:
  - `npm run lint` has no errors
  - `cargo build` compiles successfully
  - The local-real E2E suite passes: `npm run test:local`
    (takes several minutes: real Bilibili API/cookies/CDN/ffmpeg — the
    integration gate `npm test`/`cargo test` cannot provide).
    Preconditions:
    Firefox logged in to bilibili (real cookies) and no running app
    instances/dev servers — `wdio.local.conf.ts` fails fast on port
    conflicts (a leftover app instance hijacks the WebDriver bridge).
    Specs live in `e2e-tests/local/` and never run in CI; keep new
    integration coverage for user-facing flows there
- Verification is performed by a human, as a rule
- For `animate-ui` components, use the `shadcn` MCP
- For Rust compile errors → run `cargo build` in `src-tauri/` for details

## References (read on demand)

- **CONTRIBUTING.md** — architecture, directory structure, import rules,
  code style, branch/commit conventions
- **README.md** — project overview, feature list
- **references/bilibili-api-docs/** — bilibili API reference
