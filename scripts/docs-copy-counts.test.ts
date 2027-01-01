import { describe, expect, it } from 'vitest'
import { translations } from '../docs/src/i18n/ui'
import { FONTS } from '../src/features/settings/lib/fonts'
import { TWEAKCN_THEME_PRESETS } from '../src/features/settings/themePresets'

// Why: +2 covers the bilibili/bilibili-blue pair hand-defined in
// src/styles/index.css, not in the generated TWEAKCN_THEME_PRESETS
const presetCount = TWEAKCN_THEME_PRESETS.length + 2
// Why: FONTS includes the built-in `default` entry, which is not a Google Font
const fontCount = Object.keys(FONTS).length - 1
// Why: match whole numbers so "144 Theme Presets" cannot satisfy the "44" check
const hasNumber = (text: string, n: number) =>
  new RegExp(`(?<!\\d)${n}(?!\\d)`).test(text)

describe('docs copy counts match the app sources', () => {
  for (const [lang, t] of Object.entries(translations)) {
    const features = t.features as {
      list: Record<string, string>
      descriptions: Record<string, string>
    }
    it(`${lang}: theme preset and font counts`, () => {
      expect(hasNumber(features.list.theme, presetCount)).toBe(true)
      expect(hasNumber(features.descriptions.theme, presetCount)).toBe(true)
      expect(hasNumber(features.descriptions.theme, fontCount)).toBe(true)
    })
  }
})
