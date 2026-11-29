import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  CONTRAST_PAIRS,
  contrastRatio,
  PRESETS,
  readPresetBlocks,
  tokensFor,
  toLinearRgb,
} from '../docs/scripts/sync-theme-presets.mjs'

const styles = join(import.meta.dirname, '../src/styles')
const blocks = {
  ...readPresetBlocks(readFileSync(join(styles, 'theme-presets.css'), 'utf8')),
  ...readPresetBlocks(readFileSync(join(styles, 'index.css'), 'utf8')),
}

describe('docs sync-theme-presets', () => {
  it('classifies a light block as light even when a comment before it says .dark', () => {
    expect(
      Object.keys(
        readPresetBlocks(
          "/* .dark note */\n[data-theme-preset='x']{--background:#fff;}",
        ),
      ),
    ).toEqual(['light:x'])
  })

  it('computes the known WCAG contrast ratios', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 1)
    expect(contrastRatio('oklch(1 0 0)', '#ffffff')).toBeCloseTo(1, 3)
    expect(
      contrastRatio('oklch(0.62796 0.25768 29.234)', '#000000'),
    ).toBeCloseTo(5.25, 2)
    expect(contrastRatio('#808080', '#ffffff')).toBeCloseTo(3.95, 2)
  })

  it('rejects unsupported, non-numeric and translucent colors', () => {
    for (const value of [
      'oklch(50% 0.2 30)',
      'oklch(0.145.0 0 0)',
      'oklch(1 0 0 / 35%)',
    ]) {
      expect(() => toLinearRgb(value)).toThrow(`unsupported color "${value}"`)
    }
  })

  it('reads a last declaration that has no trailing semicolon', () => {
    expect(
      readPresetBlocks("[data-theme-preset='x']{--brand:#00aeec}"),
    ).toEqual({ 'light:x': { '--brand': '#00aeec' } })
  })

  it('rejects a declaration inside a block that is not terminated by ";"', () => {
    expect(() =>
      readPresetBlocks(
        "[data-theme-preset='x']{--brand:#00aeec\n--brand-strong:#0077b6;}",
      ),
    ).toThrow('"--brand" is not terminated by ";"')
  })

  it('names the preset and the missing token instead of dropping it', () => {
    expect(() =>
      tokensFor({ 'light:x': { '--background': '#fff' } }, 'light', 'x'),
    ).toThrow('preset "x" is missing --foreground, --card')
  })

  it('keeps the mock-up text pairs at AA contrast in all 8 presets, both modes', () => {
    expect(PRESETS).toHaveLength(8)
    const unreadable = PRESETS.flatMap((id) =>
      ['light', 'dark'].flatMap((mode) => {
        const tokens = tokensFor(blocks, mode, id)
        return CONTRAST_PAIRS.map(([fg, bg]) => ({
          label: `${fg.slice(2)} on ${bg.slice(2)}`,
          ratio: contrastRatio(tokens[fg], tokens[bg]),
        }))
          .filter(({ ratio }) => ratio < 4.5)
          .map(({ label }) => `${id} ${mode} ${label}`)
      }),
    )
    expect(unreadable).toEqual([])
  })
})
