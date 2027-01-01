// Why: frontmatter carries `{year}` instead of a literal year so January needs
// no content edit; check-seo.mjs asserts the built title shows the current year
// (docs/README.md "Content rules")
export const withYear = (s: string) =>
  s.replaceAll("{year}", String(new Date().getFullYear()));
