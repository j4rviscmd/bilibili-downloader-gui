# Marketing Site (Astro)

Source of the GitHub Pages site at
<https://j4rviscmd.github.io/bilibili-downloader-gui/>. Deploys automatically
via `.github/workflows/docs.yml` on pushes to `main` that touch `docs/**`.

## 🚀 Project Structure

Inside of your Astro project, you'll see the following folders and files:

```text
/
├── public/
├── src/
│   └── pages/
│       └── index.astro
└── package.json
```

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page is exposed as a route based on its file name.

There's nothing special about `src/components/`, but that's where we like to put any Astro/React/Vue/Svelte/Preact components.

Any static assets, like images, can be placed in the `public/` directory.

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |

## SEO

### SEO assertion script

`scripts/check-seo.mjs` asserts the built output (`dist/`): localized
titles/descriptions, single `<h1>`, robots.txt, FAQPage/Article/
BreadcrumbList JSON-LD, hreflang clusters, sitemap coverage, and internal
links. Run it after every content or template change:

```sh
npm run build && node scripts/check-seo.mjs
```

### Content rules (guides)

- Guide markdown lives in `src/content/guides/<lang>/<slug>.md`; every
  locale must ship all slugs (the script fails otherwise)
- Hub and comparison titles carry the current year — refresh it every
  January and bump the `updated` frontmatter field (the year is also
  asserted in `scripts/check-seo.mjs`; bump it there in the same change or
  the check fails)
- Competing apps are referred to by initials only ("Tool A" etc.). Never
  name real competitor products, companies, or URLs in guide content
- All UI strings (including `meta.*` page titles) must exist in all six
  locales in `src/i18n/ui.ts` (`scripts/check-ui.mjs` fails otherwise)
- Screenshots ship as WebP pairs in `public/`: `app-search`(-light).webp and
  `app-downloads`(-light).webp (both in the screens section) — the
  no-suffix file is the dark theme, `-light` the light one. Capture the
  macOS window including its title bar (1200×652 pt at 2x) so the traffic
  lights stay in the image, regenerate both variants together
  (`magick <src>.png -resize 1600x869! -quality 92 <name>.webp`), and keep
  `og-image.png` (1200px wide, PNG for OGP crawler compatibility) in sync
  with the light search screenshot
- `app-themes_<lang>.webp` (theme-preset gallery, 2×2, 1976×1296) is a copy
  of the README's `public/app-image(themes)_<lang>.webp`; recapture both
  together at the same size — `AppScreenshots.astro` hard-codes it as the
  `width`/`height` attributes

### Search Console setup (one-time, manual)

1. Open <https://search.google.com/search-console> and add a URL-prefix
   property for `https://j4rviscmd.github.io/bilibili-downloader-gui/`.
2. Choose the **HTML file** verification method and download the
   `google<code>.html` file.
3. Copy it to `docs/public/` and merge — GitHub Pages serves it at the
   site root once the docs workflow deploys.
4. Back in Search Console, verify and submit the sitemap
   `sitemap-index.xml`.
5. Set up <https://www.bing.com/webmasters> via "Import from Google
   Search Console".

Monthly: record average position and CTR for the target keywords
(ja: bilibili ダウンロード / bilibili ダウンローダー). Rewrite titles of
queries with impressions but no clicks. Refresh the year token in hub and
comparison guide titles every January.

## UI

### UI assertion script

`scripts/check-ui.mjs` asserts the built output (`dist/`) after every layout
or style change: the skip link and `<main id="main">`, the language switcher
and theme toggle labels, no `autoplay` on the demo video, no Google Fonts or
external scripts and stylesheets, the inline script budget (2,048 bytes per
page), the mobile menu, the theme preset radios, the scrollable table
wrappers, the architecture wrapper pages, and that `src/i18n/ui.ts` carries
the same leaf keys in all six locales. It imports `ui.ts` through Node's
built-in type stripping, so run it with Node 24:

```sh
npm run build && node scripts/check-seo.mjs && node scripts/check-ui.mjs
```

Both scripts run in the docs job of `.github/workflows/ci.yml`. HTML copied
verbatim from `public/` (the architecture diagram, the Search Console
verification file) is not checked.

### Theme presets (generated)

`src/styles/theme-presets.css` is written by `scripts/sync-theme-presets.mjs`
(the `predev` / `prebuild` hooks) from the app's preset sources at the repo
root (`src/styles/theme-presets.css` and `src/styles/index.css`) and is not
committed. Never edit it by hand: change the app sources or the sync script
and rebuild. `ThemePresetPicker.astro` reads it with `?raw` to build the
swatches, and the build fails unless it holds exactly 8 presets.

`scripts/docs-theme-presets.test.ts` at the repo root (run by the root
`npm test`) pins the sync script's parsers and contrast gate.

### Download stats (fetched at build time)

`src/data/stats.generated.json` (installer download count, release count,
latest tag) is written by `scripts/fetch-stats.mjs` (the `predev` / `prebuild`
hooks, right after the theme sync) from the GitHub Releases API and is not
committed. When the API is unreachable, rate-limited or slow (8 s timeout per
page) the script writes the committed `src/data/stats.json` instead with
`source: "fallback"` and warns on stderr, so the build never breaks on it;
`npm run check` prints the source that was used. `TrustBand.astro` shows the
numbers as four tiles: downloads floored to thousands, releases, GitHub stars
(fetched client-side like the hero, hidden until they arrive) and subtitle
languages, followed by the fetch date. Refresh `stats.json` with a recent live
value now and then; `scripts/docs-github-stats.test.ts` at the repo root pins
the asset filter and the rounding.

### Mobile header menu

Below 768px the header links and the GitHub link move into a native
`<details id="site-menu">` disclosure whose 44×44 `<summary>` is the menu
button. Keep it a `details` element: the closed state keeps its links out of
the tab order without extra markup, and `BaseLayout.astro` closes it on
Escape, outside click, and link press.

### Architecture wrapper pages

`src/pages/architecture.astro` (English) and
`src/pages/[lang]/architecture.astro` embed the generated diagram in
`public/architecture/architecture.html` through an `<iframe>` and add the
site header, a back link, and an "open in a new tab" link. Link to the
wrappers (`/architecture/`, `/<lang>/architecture/`), never to the generated
file: it is a build artifact of the app's tooling, so hand edits are off
limits, and `robots.txt` disallows it.

## Original Astro starter notes

The sections below are from the Astro minimal starter template.
