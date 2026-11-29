// Generates docs/src/styles/theme-presets.css from the app's theme sources and
// verifies the text/surface contrast of every exported preset.
//
// Why a build step instead of a committed copy: the docs CI only watches
// docs/**, so a checked-in copy of the app presets would silently go stale
// when src/styles changes (design decision C11). npm runs this through the
// predev and prebuild hooks; the output is git-ignored, never formatted.
// The pure builders are exported for scripts/docs-theme-presets.test.ts at the repo root.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const TWEAKCN_SOURCE = resolve(here, "../../src/styles/theme-presets.css");
const APP_SOURCE = resolve(here, "../../src/styles/index.css");
const OUTPUT = resolve(here, "../src/styles/theme-presets.css");

/** Export order = display order in the preset picker. */
export const PRESETS = [
  "bilibili",
  "bilibili-blue",
  "vercel",
  "nature",
  "catppuccin",
  "amber-minimal",
  "tangerine",
  "kodama-grove",
];

/** Presets that override only a few tokens, so the base preset is merged in. */
export const INHERITS = { "bilibili-blue": "bilibili" };

/** The only tokens the docs mock-up reads. */
export const TOKENS = [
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

/** Text-on-surface pairs that must reach WCAG AA in both modes. */
export const CONTRAST_PAIRS = [
  ["--foreground", "--background"],
  // The mock-up's search field paints --foreground on --card
  ["--foreground", "--card"],
  ["--card-foreground", "--card"],
];
const MIN_CONTRAST = 4.5;

/**
 * Indexes every `selector-list { declarations }` block that names a preset.
 * Returns `{ "<light|dark>:<preset id>": { "--token": "value" } }`, merged in
 * source order. Nested at-rules (@theme, @layer, @keyframes) only ever match
 * at their innermost block, which names no preset, so they drop out.
 */
export function readPresetBlocks(css) {
  const blocks = {};
  // Why: a ".dark" inside a comment before a block must not mark that block dark
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [, selectors, body] of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const mode = /\.dark\b/.test(selectors) ? "dark" : "light";
    const ids = new Set(
      [...selectors.matchAll(/\[data-theme-preset=['"]([^'"]+)['"]\]/g)].map(
        (m) => m[1],
      ),
    );
    for (const id of ids) {
      const key = `${mode}:${id}`;
      blocks[key] = Object.assign(blocks[key] ?? {}, readDeclarations(body));
    }
  }
  return blocks;
}

function readDeclarations(body) {
  const declarations = {};
  for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;}]+);?/g)) {
    // Why: a ";" missing mid-block lets the value swallow the next
    // "--token:" line, and that token then never reaches the contrast check
    if (/\n\s*--[\w-]+(?=\s*:|$)/.test(value)) {
      throw new Error(`"${name}" is not terminated by ";"`);
    }
    declarations[name] = value.trim();
  }
  return declarations;
}

const srgbToLinear = (c) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

/**
 * Parses `#rgb`, `#rrggbb` or `oklch(L C H)` into linear sRGB (0..1).
 * Throws on anything else, alpha included: a value that would turn into NaN,
 * or a translucent one taken as opaque, must not slip through the gate.
 * `context` (preset, mode, token pair) is appended to the error message.
 */
export function toLinearRgb(value, context = "") {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value ?? "");
  if (hex) {
    const full =
      hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return [0, 2, 4].map((i) =>
      srgbToLinear(parseInt(full.slice(i, i + 2), 16) / 255),
    );
  }
  const oklch =
    /^oklch\(\s*(\d*\.?\d+)\s+(\d*\.?\d+)\s+(\d*\.?\d+)\s*\)$/i.exec(
      value ?? "",
    );
  if (!oklch) {
    throw new Error(
      `unsupported color "${value}"${context ? ` (${context})` : ""}`,
    );
  }
  const [L, C, H] = oklch.slice(1).map(Number);
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  // OKLab -> LMS (Björn Ottosson's reference matrices) -> linear sRGB
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.min(1, Math.max(0, v)));
}

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** WCAG 2.x contrast ratio of two opaque colors. */
export function contrastRatio(fg, bg, context = "") {
  const [hi, lo] = [
    luminance(toLinearRgb(fg, context)),
    luminance(toLinearRgb(bg, context)),
  ].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The mock-up tokens of one preset in one mode, the inherited base preset
 * merged in. Throws when the block or any token is missing.
 */
export function tokensFor(blocks, mode, id) {
  const own = blocks[`${mode}:${id}`];
  if (!own) {
    throw new Error(
      `preset "${id}" has no ${mode} block in the app theme sources`,
    );
  }
  const base = INHERITS[id] ? blocks[`${mode}:${INHERITS[id]}`] : {};
  const merged = { ...base, ...own };
  const missing = TOKENS.filter((t) => merged[t] === undefined);
  if (missing.length > 0) {
    throw new Error(
      `preset "${id}" is missing ${missing.join(", ")} in its ${mode} block`,
    );
  }
  return Object.fromEntries(TOKENS.map((t) => [t, merged[t]]));
}

function main() {
  const blocks = {
    ...readPresetBlocks(readFileSync(TWEAKCN_SOURCE, "utf8")),
    ...readPresetBlocks(readFileSync(APP_SOURCE, "utf8")),
  };
  const block = (selector, tokens) =>
    `${selector} {\n${Object.entries(tokens)
      .map(([name, value]) => `  ${name}: ${value};`)
      .join("\n")}\n}\n\n`;

  // The contrast gate runs before anything is written, so a failing preset
  // never leaves a generated file on disk
  const MODES = ["light", "dark"];
  const failures = [];
  for (const id of PRESETS) {
    for (const mode of MODES) {
      const tokens = tokensFor(blocks, mode, id);
      for (const [fg, bg] of CONTRAST_PAIRS) {
        const ratio = contrastRatio(
          tokens[fg],
          tokens[bg],
          `${id} ${mode} ${fg} on ${bg}`,
        );
        console.log(
          `${id.padEnd(14)} ${mode.padEnd(5)} ${fg.slice(2)} on ${bg.slice(2)}: ${ratio.toFixed(2)}:1`,
        );
        if (ratio < MIN_CONTRAST) {
          failures.push(
            `${id} ${mode}: ${fg} on ${bg} = ${ratio.toFixed(2)}:1`,
          );
        }
      }
    }
  }
  if (failures.length > 0) {
    console.error(
      `\n${failures.length} pair(s) below ${MIN_CONTRAST}:1; fix the preset in src/styles before shipping:`,
    );
    for (const failure of failures) console.error(`  ${failure}`);
    process.exit(1);
  }

  // Defaults come first so a preset block always wins at equal specificity.
  let css =
    "/* GENERATED by scripts/sync-theme-presets.mjs - do not edit by hand. */\n\n";
  css +=
    block(":root", tokensFor(blocks, "light", "bilibili")) +
    block(".dark", tokensFor(blocks, "dark", "bilibili"));
  for (const id of PRESETS) {
    css += block(`[data-theme-preset='${id}']`, tokensFor(blocks, "light", id));
    css += block(
      `.dark[data-theme-preset='${id}']`,
      tokensFor(blocks, "dark", id),
    );
  }
  writeFileSync(OUTPUT, css);
  console.log(
    `\nWrote ${OUTPUT}: ${PRESETS.length} presets, all ${PRESETS.length * MODES.length * CONTRAST_PAIRS.length} contrast pairs >= ${MIN_CONTRAST}:1`,
  );
}

// Run only when executed directly, not when the test imports the parsers.
if (import.meta.main) main();
