/**
 * Markup helpers for translation strings in `ui.ts`. Both return HTML, so
 * callers must render the result with `set:html` (as a text child the tags
 * would show literally). Text is HTML-escaped first, so a translation may
 * contain `&`, `<` or `>` without being parsed as markup.
 */

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
};

/**
 * Replaces every `|` break marker with a `<wbr />` (e.g. `hero.heading`).
 */
export function br(value: string): string {
  return value
    .replace(/[&<>]/g, (char) => ENTITIES[char])
    .replace(/\|/g, "<wbr />");
}

/**
 * Turns the first closed `|…|` pair into `<mark>…</mark>` (e.g. `hero.lead`).
 * Returns the string unchanged when no closed pair exists.
 */
export function em(value: string): string {
  return value
    .replace(/[&<>]/g, (char) => ENTITIES[char])
    .replace(/\|([^|]+)\|/, "<mark>$1</mark>");
}
