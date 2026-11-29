// UI assertions against the built site (dist/): the HTML/CSS-checkable
// acceptance criteria of the docs redesign, plus i18n key parity.
// Usage: cd docs && npm run build && node scripts/check-seo.mjs && node scripts/check-ui.mjs
// Why Node 24: the i18n section imports src/i18n/ui.ts through Node's
// built-in type stripping
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const locales = ["en", "ja", "zh", "ko", "es", "fr"];
// Why: the TrustBand release-refresh script pushed per-page inline script
// totals past the old 2,048B budget; the ceiling tracks current pages plus
// headroom, not a spec (docs/README.md, "Download stats")
const INLINE_SCRIPT_BUDGET = 4096;

let failures = 0;
const check = (name, ok) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) failures++;
};

// First few items of a failure list: one broken layout component would
// otherwise turn a check line into a wall of page paths.
const list = (items, limit = 6) =>
  `${items.slice(0, limit).join(", ")}${items.length > limit ? `, ... (+${items.length - limit})` : ""}`;
const read = (...p) => {
  try {
    return readFileSync(join(dist, ...p), "utf8");
  } catch {
    return null;
  }
};
// English pages live at the site root, other locales under <loc>/
const page = (loc, ...path) => read(...(loc === "en" ? path : [loc, ...path]));

// Locale of a built page path: the first segment when it names one, root = en
const localeOf = (rel) =>
  locales.find((loc) => loc !== "en" && rel.startsWith(`${loc}/`)) ?? "en";

// --- Section: inventory ---
// Every built file as a posix path relative to dist/
const walk = (dir, ...rest) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = [...rest, entry.name];
    return entry.isDirectory()
      ? walk(join(dir, entry.name), ...rel)
      : [rel.join("/")];
  });
const built = existsSync(dist) ? walk(dist) : [];
// HTML copied verbatim from public/ (the generated architecture diagram, the
// Search Console verification file) is not a site page: it has no layout.
const pages = built
  .filter(
    (rel) => rel.endsWith(".html") && !existsSync(join(root, "public", rel)),
  )
  .map((rel) => [rel, read(rel) ?? ""]);
const cssFiles = built.filter((rel) => rel.endsWith(".css"));
const css = cssFiles.map((rel) => read(rel) ?? "").join("\n");
check(`dist/ has built pages (${pages.length})`, pages.length > 0);

// Astro emits every attribute value double-quoted; the helpers rely on that.
const attr = (tag, name) =>
  tag.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, "i"))?.[1] ?? "";
const hasAttr = (tag, name) =>
  new RegExp(`\\s${name}(?=\\s|=|/?>)`, "i").test(tag);
const words = (tag, name) => attr(tag, name).trim().split(/\s+/);
const tags = (html, name) =>
  html.match(new RegExp(`<${name}\\b[^>]*>`, "gi")) ?? [];
const tagWithId = (html, id) =>
  [...html.matchAll(/<[a-z][\w-]*\b[^>]*>/gi)].find(
    (m) => attr(m[0], "id") === id,
  );
// Why indexOf scanners, not replace/split with tag regexes: CodeQL treats
// comment/script/tag stripping regexes as incomplete HTML sanitization even
// though these helpers only reshape this site's own build output.
const dropComments = (html) => {
  let out = "";
  let i = 0;
  for (;;) {
    const start = html.indexOf("<!--", i);
    if (start === -1) return out + html.slice(i);
    out += html.slice(i, start);
    const end = html.indexOf("-->", start + 4);
    if (end === -1) return out;
    i = end + 3;
  }
};
const scanScripts = (html) => {
  const out = [];
  let i = 0;
  for (;;) {
    const open = html.indexOf("<script", i);
    if (open === -1) return out;
    const openEnd = html.indexOf(">", open);
    const close = openEnd === -1 ? -1 : html.indexOf("</script>", openEnd);
    if (close === -1) return out;
    out.push({
      open,
      tag: html.slice(open, openEnd + 1),
      content: html.slice(openEnd + 1, close),
      end: close + 9,
    });
    i = close + 9;
  }
};
const dropScriptBodies = (html) => {
  let out = "";
  let i = 0;
  for (const s of scanScripts(html)) {
    out += html.slice(i, s.open);
    i = s.end;
  }
  return out + html.slice(i);
};
const body = (html) => dropComments(html.slice(html.search(/<body[^>]*>/i)));
// Tags that are focusable by default, plus anything carrying a tabindex.
const FOCUSABLE =
  /<(?:a|area)\b[^>]*\shref\s*=\s*"[^"]*"[^>]*>|<(?:button|input|select|textarea|summary|iframe|audio|video)\b[^>]*>|<[a-z][\w-]*\b[^>]*\stabindex\s*=\s*"[^"]*"[^>]*>/gi;
const scriptsOf = (html) =>
  scanScripts(html).map((s) => ({
    tag: s.tag,
    bytes: Buffer.byteLength(s.content),
  }));

// --- Section: i18n (imports src/i18n/ui.ts through Node's type stripping) ---
let translations;
try {
  ({ translations } = await import("../src/i18n/ui.ts"));
  check(
    "ui.ts exports translations for all 6 locales",
    locales.every((loc) => translations?.[loc]),
  );
} catch (error) {
  check(`ui.ts loads (${error.message})`, false);
}
// The English guides.breadcrumb is literally "Breadcrumb", so a breadcrumb nav
// must be compared with its page locale instead of a fixed string
const breadcrumbLabels = new Set(
  locales.map((loc) => translations?.[loc]?.guides?.breadcrumb),
);

// --- Section: every page ---
const pageChecks = [
  [
    'skip link <a href="#main" class="skip-link"> is the first focusable element in <body> and precedes <header>',
    (html) => {
      const b = body(html);
      const first = [...b.matchAll(FOCUSABLE)][0];
      return (
        !!first &&
        /^<a\b/i.test(first[0]) &&
        attr(first[0], "href") === "#main" &&
        words(first[0], "class").includes("skip-link") &&
        b.search(/<header\b/i) > first.index
      );
    },
  ],
  [
    'exactly one <main>, with id="main"',
    (html) => {
      const mains = tags(body(html), "main");
      return mains.length === 1 && attr(mains[0], "id") === "main";
    },
  ],
  [
    "select#lang-switcher has an aria-label, text-base (16px) and a lang on every option",
    (html) => {
      const sel = tagWithId(html, "lang-switcher");
      if (!sel || !/^<select\b/i.test(sel[0])) return false;
      const options = tags(
        html.slice(sel.index).split("</select>")[0],
        "option",
      );
      return (
        attr(sel[0], "aria-label").trim() !== "" &&
        words(sel[0], "class").includes("text-base") &&
        options.length > 0 &&
        options.every((o) => attr(o, "lang") !== "")
      );
    },
  ],
  [
    'button#theme-toggle has an aria-label and aria-pressed; its svgs (at least one) are aria-hidden="true"',
    (html) => {
      const btn = tagWithId(html, "theme-toggle");
      if (!btn || !/^<button\b/i.test(btn[0])) return false;
      const svgs = tags(html.slice(btn.index).split("</button>")[0], "svg");
      return (
        attr(btn[0], "aria-label").trim() !== "" &&
        hasAttr(btn[0], "aria-pressed") &&
        svgs.length > 0 &&
        svgs.every((s) => attr(s, "aria-hidden") === "true")
      );
    },
  ],
  [
    "no <video> autoplay",
    (html) => tags(html, "video").every((v) => !hasAttr(v, "autoplay")),
  ],
  [
    "no <script src=>",
    (html) => scriptsOf(html).every((s) => !hasAttr(s.tag, "src")),
  ],
  [
    "no external stylesheet",
    (html) =>
      tags(html, "link")
        .filter((l) => words(l, "rel").includes("stylesheet"))
        .every((l) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(attr(l, "href"))),
  ],
  [
    "details#site-menu exists and its <summary> has text",
    (html) => {
      const menu = tagWithId(html, "site-menu");
      const summary =
        menu && /^<details\b/i.test(menu[0])
          ? html
              .slice(menu.index)
              .match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i)
          : null;
      // Trailing "<" lets the scan capture a text node that ends at the close
      return (
        !!summary &&
        [...(summary[1] + "<").matchAll(/>([^<]+)</g)].some(
          (m) => m[1].trim() !== "",
        )
      );
    },
  ],
  [
    'no alt="Icon" or aria-label="GitHub stars"; every breadcrumb nav labelled guides.breadcrumb in the page locale',
    (html, rel) =>
      !/alt="Icon"|aria-label="GitHub stars"/.test(html) &&
      tags(html, "nav")
        .filter((n) => breadcrumbLabels.has(attr(n, "aria-label")))
        .every(
          (n) =>
            attr(n, "aria-label") ===
            translations?.[localeOf(rel)]?.guides?.breadcrumb,
        ),
  ],
  [
    "a classic inline <head> script restores the dark class and the theme preset before the first stylesheet",
    (html) => {
      const head = html.slice(0, html.search(/<\/head>/i));
      const firstCss = head.search(/<link\b[^>]*rel="stylesheet"/i);
      // Quotes are dropped so the matcher survives minification either way
      const code = (s) => s.content.replace(/["'`]/g, "");
      const restore = scanScripts(head).find(
        (s) =>
          !hasAttr(s.tag.slice(7, -1), "src") &&
          !hasAttr(s.tag.slice(7, -1), "type") &&
          /classList\.add\(dark\)/.test(code(s)),
      );
      return (
        !!restore &&
        restore.open < firstCss &&
        code(restore).includes("localStorage.getItem(theme)") &&
        code(restore).includes("localStorage.getItem(themePreset)") &&
        /dataset\.themePreset\s*=\s*preset/.test(code(restore))
      );
    },
  ],
  [
    "every in-page fragment link (#id) points at an existing id, and no markup is shown literally",
    (html) =>
      [...html.matchAll(/<a\b[^>]*\shref="#([^"]+)"[^>]*>/gi)].every((m) =>
        new RegExp(`\\sid="${m[1]}"`).test(html),
      ) && !/&lt;(?:wbr|mark)/.test(html),
  ],
  [
    "lang-switcher options map the 6 locales onto the same page",
    (html) => {
      const sel = tagWithId(html, "lang-switcher");
      if (!sel) return false;
      const options = tags(
        html.slice(sel.index).split("</select>")[0],
        "option",
      );
      const values = options.map((o) => attr(o, "value"));
      const targets = values.map((v) =>
        v.replace(/\/(?:ja|zh|ko|es|fr)(?=\/|$)/, ""),
      );
      return (
        options.length === 6 &&
        new Set(targets).size === 1 &&
        options.every((o, i) =>
          attr(o, "lang") === "en"
            ? !/\/(ja|zh|ko|es|fr)\//.test(values[i])
            : values[i].includes(`/${attr(o, "lang")}/`),
        )
      );
    },
  ],
  [
    "every <table> sits in a .table-scroll region (tabindex=0, role=region, aria-labelledby pointing at an existing id)",
    (html) =>
      [...html.matchAll(/<table\b/gi)].every((t) => {
        const wrapper =
          html
            .slice(Math.max(0, t.index - 500), t.index)
            .match(/<[a-z][\w-]*\b[^>]*>\s*$/i)?.[0] ?? "";
        const label = attr(wrapper, "aria-labelledby");
        return (
          words(wrapper, "class").includes("table-scroll") &&
          attr(wrapper, "tabindex") === "0" &&
          attr(wrapper, "role") === "region" &&
          label !== "" &&
          html.includes(`id="${label}"`)
        );
      }),
  ],
  [
    "links to the architecture wrapper, not straight to the generated file",
    (html, rel) =>
      rel.endsWith("architecture/index.html") ||
      (tags(html, "a").some((a) =>
        /\/architecture\/?$/.test(attr(a, "href")),
      ) &&
        !tags(html, "a").some((a) =>
          attr(a, "href").endsWith("architecture/architecture.html"),
        )),
  ],
];
for (const [name, ok] of pageChecks) {
  const bad = pages.filter(([rel, html]) => !ok(html, rel)).map(([rel]) => rel);
  check(
    `${name}${bad.length ? ` - failing: ${list(bad)}` : ""}`,
    bad.length === 0,
  );
}
const scriptBytes = pages.map(([rel, html]) => [
  rel,
  scriptsOf(html)
    .filter((s) => attr(s.tag, "type") !== "application/ld+json")
    .reduce((n, s) => n + s.bytes, 0),
]);
const overBudget = scriptBytes.filter(([, n]) => n > INLINE_SCRIPT_BUDGET);
check(
  `inline script bytes (excl. ld+json) <= ${INLINE_SCRIPT_BUDGET} per page - largest ${Math.max(0, ...scriptBytes.map(([, n]) => n))}B${overBudget.length ? ` - over: ${list(overBudget.map(([rel, n]) => `${rel} ${n}B`))}` : ""}`,
  overBudget.length === 0,
);

// --- Section: built CSS ---
check("built CSS has cursor: pointer", /cursor\s*:\s*pointer/.test(css));
check("built CSS has color-scheme: dark", /color-scheme\s*:\s*dark/.test(css));

// Preset variables may be read only by the AppMockup scoped style; every
// site rule reads --site-* instead (design C1: the page does not re-theme)
const PRESET_VARS = [
  "--background",
  "--foreground",
  "--card",
  "--card-foreground",
  "--muted",
  "--border",
  "--primary",
  "--brand",
  "--sidebar",
];
const readsPresetVar = (body) =>
  PRESET_VARS.some((v) => new RegExp(`var\\(${v}[,)]`).test(body));
// Scope id is taken from the built page, so an Astro hash change cannot break it
const mockScope =
  page("en", "index.html")
    ?.match(/<[a-z]+\b[^>]*\bdata-app-mockup\b[^>]*>/)?.[0]
    .match(/data-astro-cid-([\w]+)/)?.[1] ?? "";
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
check(
  `preset variables are read only inside the AppMockup scope (${mockScope})`,
  mockScope !== "" &&
    rules.some(
      ([, sel, body]) =>
        sel.includes(`data-astro-cid-${mockScope}`) && readsPresetVar(body),
    ) &&
    rules.every(
      ([, sel, body]) =>
        !readsPresetVar(body) ||
        sel.includes(`data-astro-cid-${mockScope}`) ||
        /\[data-theme-preset/.test(sel),
    ),
);
check("built CSS has no hsl(var(…) reference", !css.includes("hsl(var("));
check(
  "built CSS outlines the selected swatch (input:checked + .swatch)",
  /input(\[data-astro-cid-\w+\])?:checked\+\.swatch(\[data-astro-cid-\w+\])?\{[^}]*outline:2px solid/.test(
    css,
  ),
);
// The focus ring must stand out from the page, hence --site-foreground and
// the wider offset (the :checked ring uses --site-ring)
const focusRing = rules.find(([, sel]) =>
  /input(\[data-astro-cid-\w+\])?:focus-visible\+\.swatch(\[data-astro-cid-\w+\])?$/.test(
    sel.trim(),
  ),
);
check(
  "built CSS outlines the focused swatch (input:focus-visible + .swatch: 2px solid --site-foreground, offset 4px)",
  !!focusRing &&
    /(?:^|;)outline:2px solid var\(--site-foreground\)/.test(focusRing[2]) &&
    /(?:^|;)outline-offset:4px/.test(focusRing[2]),
);
check(
  "built CSS: html has scroll-padding-top",
  /(?:^|[})])html\{[^{}]*scroll-padding-top:/.test(css),
);
// Value of one property in the rule with exactly this selector, whatever the
// declaration order ("" when the rule or the property is missing)
const declaration = (selector, property) =>
  rules
    .find(([, sel]) => sel.trim() === selector)?.[2]
    .match(new RegExp(`(?:^|;)${property}:([^;]+)`))?.[1] ?? "";
check(
  "built CSS: headings are 700 with letter-spacing 0 and line-height >= 1.3",
  declaration("h1,h2,h3", "font-weight") === "700" &&
    parseFloat(declaration("h1,h2,h3", "letter-spacing")) === 0 &&
    ["h1", "h2", "h3"].every(
      (h) => parseFloat(declaration(h, "line-height")) >= 1.3,
    ),
);
check(
  "built CSS: ja/zh h1 and ko h1-h3 plus .lead keep words whole",
  /:lang\(ja\) h1,:lang\(zh\) h1\{[^{}]*word-break:keep-all/.test(css) &&
    /:lang\(ko\) h1,:lang\(ko\) h2,:lang\(ko\) h3,:lang\(ko\) \.lead\{[^{}]*word-break:keep-all/.test(
      css,
    ),
);
check(
  "built CSS shortens animation and transition under prefers-reduced-motion: reduce",
  /@media \(prefers-reduced-motion:reduce\)\{[^{}]*\{[^{}]*animation-duration:\.01ms!important/.test(
    css,
  ) &&
    /@media \(prefers-reduced-motion:reduce\)\{[^{}]*\{[^{}]*transition-duration:\.01ms!important/.test(
      css,
    ),
);
// Any universal selector (*, html *, :where(*), *:not(.x)) with cursor: default
const universalDefault = rules.filter(
  ([, sel, body]) =>
    /(^|[\s,+>~(])\*(?![\w=])/.test(sel) && /cursor\s*:\s*default/.test(body),
);
check(
  "built CSS has no cursor: default on a universal selector",
  universalDefault.length === 0,
);
check(
  "built CSS scrolls .table-scroll horizontally",
  /\.table-scroll\{[^}]*overflow-x:auto/.test(css),
);
check(
  "built CSS keeps .skip-link focusable",
  !/\.skip-link\{[^}]*(?:display:none|visibility:hidden)/.test(css),
);

// --- Section: Google Fonts (every HTML and CSS file, public/ copies included) ---
const webfont = built.filter(
  (rel) =>
    /\.(html|css)$/.test(rel) &&
    /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(read(rel) ?? ""),
);
check(
  `no Google Fonts in built HTML/CSS${webfont.length ? ` - ${list(webfont)}` : ""}`,
  webfont.length === 0,
);

// --- Section: index pages (theme presets, demo video, hero links) ---
const PRESETS = [
  "bilibili",
  "bilibili-blue",
  "vercel",
  "nature",
  "catppuccin",
  "amber-minimal",
  "tangerine",
  "kodama-grove",
];
// A preset needs a light rule that does not start with ".dark" and a dark
// rule, both with a non-empty body; a substring test passes with the light
// rule missing because its selector is part of the dark one
const hasPresetRules = (id) =>
  ["", ".dark"].every((prefix) =>
    rules.some(
      ([, sel, body]) =>
        body.trim() !== "" &&
        sel
          .replace(/["']/g, "")
          .split(",")
          .some((s) => s.trim() === `${prefix}[data-theme-preset=${id}]`),
    ),
  );
const ruleless = PRESETS.filter((id) => !hasPresetRules(id));
check(
  `every preset id has a light and a dark [data-theme-preset] rule with a non-empty body${ruleless.length ? ` - missing: ${list(ruleless)}` : ""}`,
  ruleless.length === 0,
);
for (const loc of locales) {
  const html = page(loc, "index.html");
  check(`index ${loc}: html exists`, !!html);
  if (!html) continue;

  check(
    `index ${loc}: exactly one h1`,
    (html.match(/<h1\b/g) ?? []).length === 1,
  );

  const radios = [...html.matchAll(/<input\b[^>]*>/gi)].filter(
    (m) =>
      attr(m[0], "type").toLowerCase() === "radio" &&
      attr(m[0], "name") === "theme-preset",
  );
  const values = radios.map((m) => attr(m[0], "value"));
  const legendFieldsets = [
    ...html.matchAll(/<fieldset\b[^>]*>[\s\S]*?<\/fieldset>/gi),
  ].filter((m) => /<legend\b/i.test(m[0]));
  check(
    `index ${loc}: 8 theme-preset radios (one per preset id, default "bilibili") inside fieldset#themes with a legend`,
    radios.length === 8 &&
      new Set(values).size === 8 &&
      PRESETS.every((p) => values.includes(p)) &&
      radios.every((r) =>
        legendFieldsets.some(
          (f) =>
            attr(f[0], "id") === "themes" &&
            f.index < r.index &&
            r.index < f.index + f[0].length,
        ),
      ),
  );
  check(
    `index ${loc}: every theme-preset radio is sr-only and not disabled`,
    radios.length > 0 &&
      radios.every(
        (r) =>
          words(r[0], "class").includes("sr-only") &&
          !hasAttr(r[0], "disabled") &&
          !hasAttr(r[0], "tabindex"),
      ),
  );

  const demo = tags(html, "video").find((v) => attr(v, "id") === "app-demo");
  check(
    `index ${loc}: demo video #app-demo has controls`,
    !!demo && hasAttr(demo, "controls"),
  );

  check(
    `index ${loc}: the star count is hidden until fetched, with an sr-only label`,
    /<span hidden\b[^>]*>\s*<span class="[^"]*\bsr-only\b[^"]*"[^>]*>[^<]+<\/span>[\s\S]*?<span data-github-stars\b/.test(
      html,
    ),
  );
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
  check(
    `index ${loc}: h1 carries <wbr> exactly where hero.heading has "|"`,
    h1.includes("<wbr") ===
      (translations?.[loc]?.hero?.heading ?? "").includes("|"),
  );

  // TrustBand tiles: four numbers (data-stat) and the "as of" date
  const statTiles = [...html.matchAll(/<[a-z][\w-]*\b[^>]*>/gi)].filter((m) =>
    hasAttr(m[0], "data-stat"),
  );
  check(
    `index ${loc}: 4 stat tiles (data-stat) with a <time datetime> date`,
    statTiles.length === 4 && /<time\b[^>]*\sdatetime="[^"]+"/i.test(html),
  );

  // Why: applyReleaseSummary (src/lib/stats.ts) overwrites each span's
  // textContent, so the localized prefix must sit outside the value span and
  // glued to it — a prefix inside would be wiped on every client-side refresh
  const statValue = (name) =>
    tags(html, "span").find((s) => attr(s, "data-stat-value") === name);
  const latest = statValue("latest");
  const latestPrefix = translations?.[loc]?.stats?.latestPrefix;
  check(
    `index ${loc}: [data-stat-value] hooks for releases/latest, the latest prefix glued to its value`,
    !!statValue("releases") &&
      latestPrefix != null &&
      !!latest &&
      html.endsWith(latestPrefix, html.indexOf(latest)),
  );

  // The hero is the h1 up to the next h2 (the trust band). The download
  // section further down links the same release assets, so it is excluded.
  const rest = html.slice(html.search(/<h1\b/i));
  const hero = rest.slice(0, rest.search(/<h2\b/i));
  const heroHrefs = tags(hero, "a").map((a) => attr(a, "href"));
  check(
    `index ${loc}: hero links 2 distinct releases/latest/download/ files and 1x #download`,
    new Set(heroHrefs.filter((h) => h.includes("releases/latest/download/")))
      .size === 2 &&
      heroHrefs.filter((h) => h.startsWith("#download")).length === 1,
  );
  // The accessible name of the #download link is its sr-only span (the
  // visible text is aria-hidden); Astro escapes text, so undo the entities
  const macLink = [...hero.matchAll(/<a\b[^>]*>/gi)].find(
    (m) => attr(m[0], "href") === "#download",
  );
  const macName = (macLink &&
    hero
      .slice(macLink.index + macLink[0].length)
      .split("</a>")[0]
      .match(/<span class="[^"]*\bsr-only\b[^"]*"[^>]*>([^<]*)<\/span>/))?.[1];
  check(
    `index ${loc}: hero #download link is named hero.dlMacos`,
    (macName ?? "")
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&") === (translations?.[loc]?.hero?.dlMacos ?? ""),
  );
}

// --- Section: faq pages ---
for (const loc of locales) {
  const html = page(loc, "faq", "index.html");
  check(
    `faq ${loc}: exactly one h1`,
    (html?.match(/<h1\b/g) ?? []).length === 1,
  );
}

// --- Section: architecture wrapper pages ---
for (const loc of locales) {
  const html = page(loc, "architecture", "index.html");
  check(`architecture ${loc}: wrapper exists`, !!html);
  if (!html) continue;

  const iframe = tags(html, "iframe")[0] ?? "";
  const open =
    tags(html, "a").find((a) =>
      attr(a, "href").endsWith("architecture/architecture.html"),
    ) ?? "";
  check(
    `architecture ${loc}: <main>, titled iframe of the generated file, link opening it in a new tab`,
    /<main\b/i.test(html) &&
      attr(iframe, "title").trim() !== "" &&
      attr(iframe, "src").endsWith("architecture/architecture.html") &&
      open !== "" &&
      attr(open, "target") === "_blank",
  );
}
// --- Section: i18n key parity ---
if (translations) {
  const leafKeys = (obj, prefix = "") =>
    Object.entries(obj).flatMap(([key, value]) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? leafKeys(value, `${prefix}${key}.`)
        : [`${prefix}${key}`],
    );
  const keys = Object.fromEntries(
    locales.map((loc) => [loc, new Set(leafKeys(translations[loc] ?? {}))]),
  );
  for (const loc of locales.filter((l) => l !== "en")) {
    const missing = [...keys.en].filter((k) => !keys[loc].has(k));
    const extra = [...keys[loc]].filter((k) => !keys.en.has(k));
    check(
      `i18n ${loc}: leaf key set identical to en${missing.length ? ` - missing: ${list(missing, 20)}` : ""}${extra.length ? ` - extra: ${list(extra, 20)}` : ""}`,
      !missing.length && !extra.length,
    );
  }
  // t() returns the raw key when the lookup misses in both the locale and en
  const rendered = pages.map(([, html]) => dropScriptBodies(html)).join("\n");
  const leaked = locales
    .flatMap((loc) => [...keys[loc]])
    .filter((key) => key.length >= 6 && rendered.includes(key));
  check(
    `no i18n key rendered literally in HTML${leaked.length ? ` - ${[...new Set(leaked)].join(", ")}` : ""}`,
    leaked.length === 0,
  );
  // Every literal t("x.y") in the sources must be an en leaf key: a typo
  // renders as the raw key (dynamic template-literal keys are out of scope)
  const sources = walk(join(root, "src")).filter(
    (rel) => /\.(astro|ts)$/.test(rel) && rel !== "i18n/ui.ts",
  );
  const literalKeys = sources.flatMap((rel) =>
    [
      ...readFileSync(join(root, "src", rel), "utf8").matchAll(
        /\bt\(\s*(["'])([^"']+)\1\s*\)/g,
      ),
    ].map((m) => m[2]),
  );
  const unknown = [...new Set(literalKeys.filter((k) => !keys.en.has(k)))];
  check(
    `every literal t("…") key in src/**/*.astro and src/**/*.ts is an en leaf key (${new Set(literalKeys).size} keys in ${sources.length} files)${unknown.length ? ` - unknown: ${list(unknown, 20)}` : ""}`,
    literalKeys.length > 0 && unknown.length === 0,
  );
}

// --- Section: release asset names (docs/src/lib/releases.ts vs .github/workflows/release.yml) ---
let releaseFiles;
let releaseWorkflow;
try {
  ({ RELEASE_FILES: releaseFiles } = await import("../src/lib/releases.ts"));
  releaseWorkflow = readFileSync(
    join(root, "../.github/workflows/release.yml"),
    "utf8",
  );
} catch (error) {
  check(`releases.ts and release.yml load (${error.message})`, false);
}
if (releaseFiles && releaseWorkflow) {
  // Renaming an asset on one side only silently 404s every download button
  const fixedNames = new Set(
    [...releaseWorkflow.matchAll(/fixedName:\s*['"]([^'"]+)['"]/g)].map(
      (m) => m[1],
    ),
  );
  const unlinked = Object.values(releaseFiles).filter(
    (f) => !fixedNames.has(f),
  );
  check(
    `every RELEASE_FILES name is a fixedName in release.yml (${Object.keys(releaseFiles).length} files)${unlinked.length ? ` - unlinked: ${list(unlinked)}` : ""}`,
    Object.keys(releaseFiles).length > 0 && unlinked.length === 0,
  );
}

// --- Section: download stats (src/data/stats.generated.json, written by scripts/fetch-stats.mjs) ---
let stats;
try {
  stats = JSON.parse(
    readFileSync(join(root, "src/data/stats.generated.json"), "utf8"),
  );
} catch (error) {
  check(`stats.generated.json loads (${error.message})`, false);
}
if (stats) {
  check(
    `stats.generated.json source: ${stats.source} (fetched ${stats.fetchedAt}, ${stats.installerDownloads} installer downloads, ${stats.releases} releases, ${stats.latestTag})`,
    (stats.source === "live" || stats.source === "fallback") &&
      stats.installerDownloads >= 0 &&
      stats.releases > 0,
  );
}

console.log(failures ? `\n${failures} FAILURES` : "\nALL PASS");
process.exit(failures ? 1 : 0);
