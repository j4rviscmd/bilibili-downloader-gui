export type FontGroup = 'default' | 'sans' | 'serif' | 'mono' | 'display'

export type FontDef = { label: string; group: FontGroup; weights?: string }

type GoogleFont = FontDef & {
  group: Exclude<FontGroup, 'default'>
  weights: string
}

function g(
  label: string,
  group: GoogleFont['group'],
  weights: string,
): GoogleFont {
  return { label, group, weights }
}

export const FONTS = {
  default: { label: 'Default', group: 'default' },

  'biz-udgothic': g('BIZ UDGothic', 'sans', '400;700'),
  'biz-udpgothic': g('BIZ UDPGothic', 'sans', '400;700'),
  dotgothic16: g('DotGothic16', 'sans', '400'),
  'ibm-plex-sans-jp': g('IBM Plex Sans JP', 'sans', '400;500;600;700'),
  kosugi: g('Kosugi', 'sans', '400'),
  'kosugi-maru': g('Kosugi Maru', 'sans', '400'),
  'line-seed-jp': g('LINE Seed JP', 'sans', '400;700'),
  'm-plus-1': g('M PLUS 1', 'sans', '400..700'),
  'm-plus-1p': g('M PLUS 1p', 'sans', '400;500;700'),
  'm-plus-2': g('M PLUS 2', 'sans', '400..700'),
  'm-plus-rounded-1c': g('M PLUS Rounded 1c', 'sans', '400;500;700'),
  'm-plus-u': g('M PLUS U', 'sans', '400..700'),
  'mochiy-pop-one': g('Mochiy Pop One', 'sans', '400'),
  'mochiy-pop-p-one': g('Mochiy Pop P One', 'sans', '400'),
  'monomaniac-one': g('Monomaniac One', 'sans', '400'),
  murecho: g('Murecho', 'sans', '400..700'),
  'rocknroll-one': g('RocknRoll One', 'sans', '400'),
  'sawarabi-gothic': g('Sawarabi Gothic', 'sans', '400'),
  'shippori-antique': g('Shippori Antique', 'sans', '400'),
  'shippori-antique-b1': g('Shippori Antique B1', 'sans', '400'),
  stick: g('Stick', 'sans', '400'),
  'tsukimi-rounded': g('Tsukimi Rounded', 'sans', '400;500;600;700'),
  'wdxl-lubrifont-jp-n': g('WDXL Lubrifont JP N', 'sans', '400'),
  'yusei-magic': g('Yusei Magic', 'sans', '400'),
  'zen-kaku-gothic-antique': g(
    'Zen Kaku Gothic Antique',
    'sans',
    '400;500;700',
  ),
  'zen-kaku-gothic-new': g('Zen Kaku Gothic New', 'sans', '400;500;700'),
  'zen-kurenaido': g('Zen Kurenaido', 'sans', '400'),
  'zen-maru-gothic': g('Zen Maru Gothic', 'sans', '400;500;700'),

  aoboshi: g('Aoboshi One', 'serif', '400'),
  'biz-udmincho': g('BIZ UDMincho', 'serif', '400;700'),
  'biz-udpmincho': g('BIZ UDPMincho', 'serif', '400;700'),
  'hina-mincho': g('Hina Mincho', 'serif', '400'),
  'kaisei-decol': g('Kaisei Decol', 'serif', '400;500;700'),
  'kaisei-harunoumi': g('Kaisei HarunoUmi', 'serif', '400;500;700'),
  'kaisei-opti': g('Kaisei Opti', 'serif', '400;500;700'),
  'kaisei-tokumin': g('Kaisei Tokumin', 'serif', '400;500;700'),
  'kiwi-maru': g('Kiwi Maru', 'serif', '400;500'),
  'new-tegomin': g('New Tegomin', 'serif', '400'),
  'noto-serif-jp': g('Noto Serif JP', 'serif', '400..700'),
  'sawarabi-mincho': g('Sawarabi Mincho', 'serif', '400'),
  'shippori-mincho': g('Shippori Mincho', 'serif', '400;500;600;700'),
  'shippori-mincho-b1': g('Shippori Mincho B1', 'serif', '400;500;600;700'),
  'yuji-boku': g('Yuji Boku', 'serif', '400'),
  'yuji-mai': g('Yuji Mai', 'serif', '400'),
  'yuji-syuku': g('Yuji Syuku', 'serif', '400'),
  'zen-antique': g('Zen Antique', 'serif', '400'),
  'zen-antique-soft': g('Zen Antique Soft', 'serif', '400'),
  'zen-old-mincho': g('Zen Old Mincho', 'serif', '400;500;600;700'),

  'm-plus-1-code': g('M PLUS 1 Code', 'mono', '400..700'),

  'cherry-bomb-one': g('Cherry Bomb One', 'display', '400'),
  chokokutai: g('Chokokutai', 'display', '400'),
  'darumadrop-one': g('Darumadrop One', 'display', '400'),
  'dela-gothic-one': g('Dela Gothic One', 'display', '400'),
  'hachi-maru-pop': g('Hachi Maru Pop', 'display', '400'),
  kapakana: g('Kapakana', 'display', '400'),
  'klee-one': g('Klee One', 'display', '400;600'),
  'palette-mosaic': g('Palette Mosaic', 'display', '400'),
  'potta-one': g('Potta One', 'display', '400'),
  'rampart-one': g('Rampart One', 'display', '400'),
  'reggae-one': g('Reggae One', 'display', '400'),
  'rock-3d': g('Rock 3D', 'display', '400'),
  shizuru: g('Shizuru', 'display', '400'),
  'slackside-one': g('Slackside One', 'display', '400'),
  'train-one': g('Train One', 'display', '400'),
  yomogi: g('Yomogi', 'display', '400'),
  'yuji-hentaigana-akari': g('Yuji Hentaigana Akari', 'display', '400'),
  'yuji-hentaigana-akebono': g('Yuji Hentaigana Akebono', 'display', '400'),
} as const satisfies Record<string, FontDef>

export type FontFamily = keyof typeof FONTS

export const DEFAULT_FONT_FAMILY: FontFamily = 'default'

export const FONT_LOAD_TIMEOUT_MS = 8_000

export const FONT_GROUPS = [
  { value: 'sans', labelKey: 'settings.font_group_sans' },
  { value: 'serif', labelKey: 'settings.font_group_serif' },
  { value: 'mono', labelKey: 'settings.font_group_mono' },
  { value: 'display', labelKey: 'settings.font_group_display' },
] as const

// Why: fetched at runtime as a stylesheet link, so Tauri's CSP must allow
// this host for styles and fonts.gstatic.com for the font binaries the CSS
// pulls in (security.csp in src-tauri/tauri.conf.json, pinned by the CSP
// test in fonts.test.ts).
const GOOGLE_CSS = 'https://fonts.googleapis.com/css2'

export function isGoogleFont(def: FontDef): def is GoogleFont {
  return def.group !== 'default'
}

export function fontStack(key: FontFamily): string {
  const def = FONTS[key]
  return isGoogleFont(def)
    ? `'${def.label}', var(--app-font)`
    : 'var(--app-font)'
}

export function resolveFontFamily(value: unknown): FontFamily {
  return typeof value === 'string' && Object.keys(FONTS).includes(value)
    ? (value as FontFamily)
    : DEFAULT_FONT_FAMILY
}

function googleFamilyParam(label: string, weights: string): string {
  return `family=${encodeURIComponent(label).replace(/%20/g, '+')}:wght@${weights}`
}

// Note: display=swap keeps the fallback stack visible until the webfont
// finishes downloading, so text never turns invisible while loading
// (https://developers.google.com/fonts/docs/css2)
function googleHref(def: GoogleFont): string {
  return `${GOOGLE_CSS}?display=swap&${googleFamilyParam(def.label, def.weights)}`
}

function setLink(
  id: string,
  href: string,
  before: Element | null = null,
): HTMLLinkElement {
  let link = document.getElementById(id) as HTMLLinkElement | null
  if (!link) {
    link = document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    if (before) before.before(link)
    else document.head.append(link)
  }
  if (link.getAttribute('href') !== href) link.href = href
  return link
}

function applyGoogleFont(key: FontFamily, href: string): HTMLLinkElement {
  const link = setLink('app-font', href)
  document.documentElement.style.setProperty('--app-font-pick', fontStack(key))
  return link
}

export function applyFont(value: unknown): void {
  const key = resolveFontFamily(value)
  const def = FONTS[key]
  if (!isGoogleFont(def)) {
    const html = document.documentElement
    html.style.removeProperty('--app-font-pick')
    document.getElementById('app-font')?.remove()
    return
  }
  applyGoogleFont(key, googleHref(def))
}

// Why: the link's load event only proves the CSS arrived, not that a face
// is actually usable (e.g. the font binaries are blocked), so success
// additionally requires document.fonts.load() to resolve with at least one
// loaded face (CSS Font Loading API).
export function loadFont(value: unknown): Promise<boolean> {
  const key = resolveFontFamily(value)
  const def = FONTS[key]
  if (!isGoogleFont(def)) {
    applyFont(key)
    return Promise.resolve(true)
  }
  const href = googleHref(def)
  const alreadyApplied =
    document.getElementById('app-font')?.getAttribute('href') === href
  const link = applyGoogleFont(key, href)
  return new Promise((resolve) => {
    let settled = false
    const finish = (ok: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      link.removeEventListener('load', onLoad)
      link.removeEventListener('error', onError)
      resolve(ok)
    }
    const checkFaces = () => {
      // Note: happy-dom (the vitest environment) ships no document.fonts,
      // so the component tests depend on this branch resolving as success.
      if (!document.fonts) {
        finish(true)
        return
      }
      document.fonts.load(`1em "${def.label}"`, 'Aaあ').then(
        (faces) => finish(faces.length > 0),
        () => finish(false),
      )
    }
    const onLoad = () => checkFaces()
    const onError = () => finish(false)
    const timer = setTimeout(() => finish(false), FONT_LOAD_TIMEOUT_MS)
    if (alreadyApplied && link.sheet) {
      checkFaces()
    } else {
      link.addEventListener('load', onLoad)
      link.addEventListener('error', onError)
    }
  })
}

// Why: text= makes Google Fonts return per-glyph subsetted CSS, so opening
// the dropdown fetches only the preview glyphs instead of every listed JP
// family in full (https://developers.google.com/fonts/docs/css2)
export function loadFontPreviews(sample: string): void {
  const google = Object.values(FONTS).filter(isGoogleFont)
  const families = google
    .map((def) => googleFamilyParam(def.label, '400'))
    .join('&')
  const text = `${google.map((def) => def.label).join('')}${sample}`
  setLink(
    'font-previews',
    `${GOOGLE_CSS}?display=swap&${families}&text=${encodeURIComponent(text)}`,
    document.getElementById('app-font'),
  )
}
