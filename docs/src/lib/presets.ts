/**
 * Theme preset ids offered in the hero swatch picker, in display order.
 * `bilibili` is the app default and is rendered with no `data-theme-preset`.
 */
export const THEME_PRESETS = [
  "bilibili",
  "bilibili-blue",
  "vercel",
  "nature",
  "catppuccin",
  "amber-minimal",
  "tangerine",
  "kodama-grove",
] as const;

export type PresetId = (typeof THEME_PRESETS)[number];
type Mode = "light" | "dark";

export interface SwatchColors {
  background: string;
  brand: string;
}

/**
 * Extracts the light/dark `--background` and `--brand` (or `--primary`) of
 * every preset from the generated theme-presets.css at build time. Throws
 * unless all presets are complete, so a broken sync fails the build instead
 * of shipping blank swatches.
 */
export function parsePresetSwatches(
  css: string,
): Record<PresetId, Record<Mode, SwatchColors>> {
  // Raw declarations per preset and mode
  const raw: Partial<Record<PresetId, Record<Mode, Record<string, string>>>> =
    {};
  // Comments are stripped first so a ".dark" inside one cannot mark a block as dark
  const blocks = css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/([^{}]+)\{([^{}]*)\}/g);
  for (const [, selector = "", body = ""] of blocks) {
    const id = selector.match(/data-theme-preset\s*=\s*['"]?([\w-]+)/)?.[1] as
      | PresetId
      | undefined;
    if (!id || !(THEME_PRESETS as readonly string[]).includes(id)) continue;
    const mode: Mode = /\.dark(?![\w-])/.test(selector) ? "dark" : "light";
    const vars = (raw[id] ??= { light: {}, dark: {} })[mode];
    for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g))
      vars[name] = value.trim();
  }

  const swatches = {} as Record<PresetId, Record<Mode, SwatchColors>>;
  const missing: string[] = [];
  for (const id of THEME_PRESETS) {
    for (const mode of ["light", "dark"] as const) {
      const v: Record<string, string> = raw[id]?.[mode] ?? {};
      const brand = v["--brand"] ?? v["--primary"];
      if (v["--background"] && brand) {
        (swatches[id] ??= {} as Record<Mode, SwatchColors>)[mode] = {
          background: v["--background"],
          brand,
        };
      } else {
        missing.push(`${id} (${mode})`);
      }
    }
  }
  if (missing.length)
    throw new Error(
      "theme-presets.css: every preset needs --background and --brand (or --primary) in light and dark; incomplete: " +
        missing.join(", "),
    );
  return swatches;
}
