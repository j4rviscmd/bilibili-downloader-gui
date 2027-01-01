# Contributing to Bilibili Downloader GUI

Thank you for your interest in contributing to Bilibili Downloader GUI!
This document covers workflow conventions, project architecture, and
code rules.

## Table of Contents

- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [Project Structure](#project-structure)
- [Code Style](#code-style)
- [Testing](#testing)
- [macOS Release Signing](#macos-release-signing)
- [Dependency Vulnerability Ignores](#dependency-vulnerability-ignores)

## Getting Started

Requires **Node.js 24.22.1+**, **Rust (stable)**, and the platform-specific
[Tauri prerequisites](https://tauri.app/start/prerequisites/) (Xcode CLT
on macOS, MSVC Build Tools + WebView2 on Windows).

The repo pins the 24.x line in `.nvmrc`; version managers such as fnm and
nvm pick it up (`fnm use` / `nvm use`), and the workflows read the same
file. 24.22.1 is the floor required by the E2E suite (`e2e-tests/`,
WebdriverIO 10). `npm` refuses to install on older Node because `.npmrc`
sets `engine-strict`.

```bash
npm install && npm run tauri dev
```

`npm install` also activates the git hooks in `.githooks/` (via
`core.hooksPath`, see the `prepare` script). `pre-commit` runs
`cargo fmt` and `prettier --write` on staged files and re-stages them;
CI remains the fail-safe gate if the hook is bypassed. `pre-push`
rejects any direct push to `main` (create, update, or delete) —
`main` accepts PR merges only.

See `package.json` scripts for all available commands.

## Development Workflow

This project follows **GitHub Flow**. All changes go through feature
branches and pull requests — never commit directly to `main`.

### Branch Naming

Use descriptive branch names with prefixes:

- `feat/` — new features (e.g., `feat/add-download-queue`)
- `fix/` — bug fixes (e.g., `fix/cookie-parsing-error`)
- `docs/` — documentation changes (e.g., `docs/update-readme`)
- `refactor/` — code refactoring (e.g., `refactor/simplify-api-calls`)
- `chore/`, `test/`, `ci/`, `perf/` — the other Conventional Commits types

Use the Conventional Commits type as the prefix, so the branch name matches
the PR title.

### Commit Message Convention

This project uses
[Conventional Commits](https://www.conventionalcommits.org/).

```text
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

| Type       | Description                                      |
| ---------- | ------------------------------------------------ |
| `feat`     | A new feature                                    |
| `fix`      | A bug fix                                        |
| `docs`     | Documentation changes                            |
| `style`    | Code style changes (formatting, no logic change) |
| `refactor` | Code refactoring (no feature or fix)             |
| `test`     | Adding or updating tests                         |
| `chore`    | Maintenance tasks (deps, configs, etc.)          |
| `ci`       | CI/CD configuration changes                      |

Release-triggering types are `feat`, `fix`, `perf`, and `revert`
(see the Releases section in AGENTS.md). Use a non-triggering type
(`chore`, `style`, `test`, `docs`, `refactor`, `ci`) for changes with
no end-user impact — dev-only code, CI, tooling, internal refactors —
so release-please does not ship a pointless version. PRs are
squash-merged with the PR title as the `main` commit, so put the
type in the PR title too. The required `PR Title` check enforces
this; an optional `(scope)` is allowed.

Examples:

```bash
feat(video): add batch download support
fix(cookie): handle Firefox cookie encryption on macOS
docs(readme): update installation instructions
```

### Submitting Pull Requests

Before submitting:

1. Ensure your branch is up to date with `main`
2. Run type checking: `npm run typecheck`
3. Run linting: `npm run lint`
4. Run tests: `npm test` (and `cargo test` in `src-tauri/` for Rust
   changes)
5. Test your changes locally with `npm run tauri dev`

PR guidelines:

- **One PR per feature/fix** — keep PRs focused and reviewable
- **Write a clear description** — explain what and why
- **Reference related issues** — use `Fixes #123` or `Closes #123`
- **Keep commits clean** — squash or rebase if needed before merging
- **Write in English** — PR titles/descriptions, commit messages, and
  code comments
- **CI must be green before review** — PRs are reviewed only after the
  `ci-status` aggregate and every separately required check
  (`Secret Scan`, `PR Title`, CodeQL, Socket Security) passes
- **CodeQL scans every PR** (JavaScript/TypeScript, Actions, Rust;
  Rust and JS/TS are skipped when the PR changes no matching paths —
  see `AGENTS.md` → Path-gated jobs) — its checks are required:
  analysis/configuration errors fail the `Analyze (...)` checks, and
  error/critical/high alerts fail the `CodeQL` results check;
  lower-severity alerts are triaged in the Security tab
- **Socket Security scans dependency changes on every PR** (npm + Cargo
  manifests) for supply-chain risk such as malware and typosquats —
  its check is required; known malware fails it and blocks the merge

## Project Structure

### Frontend (co-location)

The frontend uses a **feature-based, co-located** folder strategy:

```txt
src/
  ├── app/          # Application wiring (providers, store)
  ├── pages/        # Route-level screens (one folder per route)
  ├── features/     # Feature modules (video, settings, history, ...)
  ├── shared/       # Cross-feature building blocks (ui, layout, hooks, ...)
  ├── components/   # shadcn/ui components (install target)
  ├── lib/          # shadcn utilities like cn() (install target)
  ├── hooks/        # shadcn hooks (install target)
  ├── i18n/         # react-i18next setup + locales/
  ├── styles/       # Global styles (Tailwind CSS)
  └── assets/       # Static assets
```

> `src/components`, `src/lib`, and `src/hooks` are the install targets
> configured in `components.json`. Install shadcn/ui components with
> `npx shadcn@latest add <component>` instead of creating files by hand.

Each feature in `src/features/` co-locates everything it needs:

```txt
features/video/
  ├── ui/          # Feature-specific UI components
  ├── model/       # Redux Toolkit slice, selectors
  ├── hooks/       # Feature hooks
  ├── api/         # Feature-specific API functions
  ├── lib/         # Internal utilities for the feature
  ├── types.ts     # Feature-local types
  └── index.ts     # Public API (recommended import entry point)
```

### Import Rules

- `pages` may import from `features` and `shared`
- `features` must not import from `pages`
- Avoid importing directly from other `features`. Prefer composition in
  `pages`
- Prefer importing from a feature's `index.ts` (public API) instead of
  deep paths

### Backend (Tauri / Rust)

```txt
src-tauri/src/
  ├── main.rs       # Entry point (kept thin)
  ├── lib.rs        # App root module / command definitions
  ├── handlers/     # Implementations of Tauri commands
  ├── models/       # Data structures (requests/responses, etc.)
  ├── utils/        # Utilities (downloads, subtitles, danmaku, CDN selection, ...)
  ├── store/        # Persistent stores
  └── ...           # menu.rs, window.rs, emits.rs, constants.rs
```

- The Rust command name must match the string passed to `invoke()` on
  the TypeScript side (snake_case)
- New commands must be registered in the `invoke_handler`
  (`generate_handler!`) in `src-tauri/src/lib.rs`
- Dev-only features are gated behind `#[cfg(debug_assertions)]`

### Architecture Diagram (docs site)

The interactive architecture diagram published at
`/architecture/architecture.html` on the docs site is generated with
[Archify](https://github.com/tt-a1i/archify). Its checked-in source is
`docs/public/architecture/architecture.json` (typed JSON; nodes carry
`sources` references into this repository, pinned to a specific revision in
`meta.repository`).

- Regenerate when the architecture meaningfully changes (new subsystem,
  changed IPC/event flow, moved persistence): update the JSON, bump
  `meta.repository.revision` to the new HEAD, then run `finalize` from the
  [archify skill](https://github.com/tt-a1i/archify). `bin/archify.mjs` lives
  in the skill's `archify/` directory, so point at your checkout and run from
  the repository root:
  `node <skill-dir>/archify/bin/archify.mjs finalize architecture docs/public/architecture/architecture.json docs/public/architecture/architecture.html --repo-root . --quality showcase --json`
  — the command verifies every source citation against the pinned revision.
- The HTML is a self-contained artifact; never hand-edit it.
- The docs nav links to wrapper pages that embed the generated file in an
  iframe (`docs/src/pages/architecture.astro` and
  `pages/[lang]/architecture.astro`; label from the `nav.architecture` i18n
  key in `docs/src/i18n/ui.ts`, all six locales).

## Code Style

One rule beyond what CI enforces:

- All user-facing text must use i18n (`react-i18next`)

## Testing

```bash
npm test && cd src-tauri && cargo test
```

Two policies to know:

- Every new or changed testable logic ships with unit tests
- Tests never hit live Bilibili APIs — network code is tested against
  a local [wiremock](https://crates.io/crates/wiremock) server
- Tests that spawn a child process (fake ffmpeg executors, `chmod`, the
  functional AAC probe) must be annotated `#[serial]`
  ([serial_test](https://crates.io/crates/serial_test)) — parallel
  single-thread tokio runtimes race on SIGCHLD child reaping, which
  intermittently fails spawn-requiring tests on CI

## macOS Release Signing

`release.yml` signs macOS bundles with a **self-signed certificate** (no
Apple Developer account). Its designated requirement (`identifier … and
certificate leaf = H"…"`) is the same for every build, so macOS keeps the
permissions users granted to the app — such as access to the `Downloads`
folder — across updates (#985). An ad-hoc signature (the
`"signingIdentity": "-"` fallback in `src-tauri/tauri.conf.json`, used by
local builds) is keyed to a per-build hash and makes macOS ask again on
every update. The certificate does not satisfy Gatekeeper: builds are
still not notarized.

- Secrets: `MACOS_SIGNING_CERTIFICATE` (base64 `.p12`) and
  `MACOS_SIGNING_CERTIFICATE_PASSWORD`. The workflow imports them into a
  temporary keychain and passes the certificate's common name as
  `APPLE_SIGNING_IDENTITY`, which overrides `tauri.conf.json`. Do not
  switch to `APPLE_CERTIFICATE`: Tauri's built-in import only accepts
  Apple-issued certificate names.
- A post-build step fails the job if the bundle's designated requirement
  is still cdhash-based — a safety net in case a build ever falls back to
  the ad-hoc `"-"` unnoticed.
- To create or rotate the certificate, generate a self-signed code-signing
  certificate whose common name is exactly the `APPLE_SIGNING_IDENTITY`
  value in `release.yml`, with a long validity (users are asked again
  once whenever the certificate changes), then update both secrets:

  ```bash
  openssl req -x509 -newkey rsa:4096 -nodes -days 36500 \
    -subj "/CN=bilibili-downloader-gui Release Signing" \
    -addext "keyUsage=critical,digitalSignature" \
    -addext "extendedKeyUsage=critical,codeSigning" \
    -keyout key.pem -out cert.pem
  openssl pkcs12 -export -legacy -inkey key.pem -in cert.pem -out signing.p12
  openssl base64 -A -in signing.p12 | gh secret set MACOS_SIGNING_CERTIFICATE
  gh secret set MACOS_SIGNING_CERTIFICATE_PASSWORD
  ```

  `-legacy` keeps the `.p12` importable by the macOS keychain (needs
  OpenSSL 3). The last command prompts for the `.p12` password. Keep an
  encrypted backup of `signing.p12`.

- To build a signed bundle locally, import the `.p12` into a keychain and
  run:

  ```bash
  APPLE_SIGNING_IDENTITY="bilibili-downloader-gui Release Signing" npm run tauri build
  ```

## Dependency Vulnerability Ignores

`src-tauri/osv-scanner.toml`, `docs/osv-scanner.toml` and
`e2e-tests/osv-scanner.toml` list the OSV findings that are ignored on
purpose. Each sits next to the lockfile it applies to — an
`osv-scanner.toml` only covers lockfiles in its own directory. Scorecard's
Vulnerabilities check is binary (one open finding in any lockfile scores 0)
and honors these files.

- Ignore a finding only when no dependency update can remove it in the
  current design. If an update removes it, update instead.
- State the reachability and the condition that removes the entry in
  `reason`, then delete the entry once that condition lands. Do not set
  `ignoreUntil`: an expired entry silently turns the daily Scorecard run
  back to 0.
- The key is `[[IgnoredVulns]]`. An unknown key makes osv-scanner skip the
  whole file, so check stderr after editing:

  ```bash
  osv-scanner scan --lockfile package-lock.json --lockfile e2e-tests/package-lock.json --lockfile docs/package-lock.json --lockfile src-tauri/Cargo.lock
  ```

---

Thank you for contributing!
