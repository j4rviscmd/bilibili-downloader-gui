import { describe, expect, it } from 'vitest'
import { translations } from '../docs/src/i18n/ui'
import { FONTS } from '../src/features/settings/lib/fonts'
import { TWEAKCN_THEME_PRESETS } from '../src/features/settings/themePresets'

// Why: +2 covers the bilibili/bilibili-blue pair hand-defined in
// src/styles/index.css, not in the generated TWEAKCN_THEME_PRESETS
const presetCount = TWEAKCN_THEME_PRESETS.length + 2
// Why: FONTS includes the built-in `default` entry, which is not a Google Font
const fontCount = Object.keys(FONTS).length - 1

describe('docs copy counts match the app sources', () => {
  for (const [lang, t] of Object.entries(translations)) {
    const features = t.features as {
      list: Record<string, string>
      descriptions: Record<string, string>
    }
    it(`${lang}: theme preset and font counts`, () => {
      expect(features.list.theme).toContain(String(presetCount))
      expect(features.descriptions.theme).toContain(String(presetCount))
      expect(features.descriptions.theme).toContain(String(fontCount))
    })
  }
})
