import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyFont,
  DEFAULT_FONT_FAMILY,
  FONT_LOAD_TIMEOUT_MS,
  fontStack,
  loadFont,
  loadFontPreviews,
  resolveFontFamily,
} from './fonts'

const html = () => document.documentElement
const link = (id: string) =>
  document.getElementById(id) as HTMLLinkElement | null

function stubFonts(faces: unknown[]): void {
  Object.defineProperty(document, 'fonts', {
    value: { load: vi.fn().mockResolvedValue(faces) },
    configurable: true,
  })
}

beforeEach(() => {
  html().style.removeProperty('--app-font-pick')
  link('app-font')?.remove()
  link('font-previews')?.remove()
})

afterEach(() => {
  vi.useRealTimers()
  delete (document as { fonts?: unknown }).fonts
})

describe('resolveFontFamily', () => {
  it('returns a known key', () => {
    expect(resolveFontFamily('m-plus-1')).toBe('m-plus-1')
  })

  it('falls back to default for unknown, non-string and prototype names', () => {
    expect(resolveFontFamily('not-a-font')).toBe(DEFAULT_FONT_FAMILY)
    expect(resolveFontFamily(undefined)).toBe(DEFAULT_FONT_FAMILY)
    expect(resolveFontFamily('toString')).toBe(DEFAULT_FONT_FAMILY)
  })
})

describe('fontStack', () => {
  it('prefixes the family and keeps the per-language stack as fallback', () => {
    expect(fontStack('m-plus-1')).toBe(`'M PLUS 1', var(--app-font)`)
  })

  it('is the per-language stack alone for the default', () => {
    expect(fontStack('default')).toBe('var(--app-font)')
  })
})

describe('applyFont', () => {
  it('removes the override and the stylesheet for the default', () => {
    applyFont('m-plus-1')
    applyFont('default')

    expect(html().style.getPropertyValue('--app-font-pick')).toBe('')
    expect(link('app-font')).toBeNull()
  })

  it('loads only the chosen family and sets the override', () => {
    applyFont('zen-kaku-gothic-new')

    expect(link('app-font')?.getAttribute('href')).toBe(
      'https://fonts.googleapis.com/css2?display=swap&family=Zen+Kaku+Gothic+New:wght@400;500;700',
    )
    expect(html().style.getPropertyValue('--app-font-pick')).toBe(
      `'Zen Kaku Gothic New', var(--app-font)`,
    )
  })

  it('reuses the link element and swaps its href when the family changes', () => {
    applyFont('m-plus-1')
    const first = link('app-font')

    applyFont('klee-one')

    expect(link('app-font')).toBe(first)
    expect(first?.getAttribute('href')).toContain('family=Klee+One')
  })

  it('treats an unknown value as the default', () => {
    applyFont('nope')

    expect(link('app-font')).toBeNull()
    expect(html().style.getPropertyValue('--app-font-pick')).toBe('')
  })
})

describe('loadFont', () => {
  it('resolves true for the default without a stylesheet', async () => {
    await expect(loadFont('default')).resolves.toBe(true)
    expect(link('app-font')).toBeNull()
  })

  it('resolves true once the stylesheet loaded and the font faces are usable', async () => {
    stubFonts([{}])

    const p = loadFont('m-plus-1')
    link('app-font')?.dispatchEvent(new Event('load'))

    await expect(p).resolves.toBe(true)
    expect(document.fonts.load).toHaveBeenCalledWith('1em "M PLUS 1"', 'Aaあ')
  })

  it('resolves false when the stylesheet fails', async () => {
    const p = loadFont('m-plus-1')
    link('app-font')?.dispatchEvent(new Event('error'))

    await expect(p).resolves.toBe(false)
  })

  it('resolves false when no face could be loaded', async () => {
    stubFonts([])

    const p = loadFont('m-plus-1')
    link('app-font')?.dispatchEvent(new Event('load'))

    await expect(p).resolves.toBe(false)
  })

  it('resolves false when the faces API rejects', async () => {
    Object.defineProperty(document, 'fonts', {
      value: { load: vi.fn().mockRejectedValue(new Error('x')) },
      configurable: true,
    })

    const p = loadFont('m-plus-1')
    link('app-font')?.dispatchEvent(new Event('load'))

    await expect(p).resolves.toBe(false)
  })

  it('resolves false after the timeout', async () => {
    vi.useFakeTimers()

    const p = loadFont('m-plus-1')
    await vi.advanceTimersByTimeAsync(FONT_LOAD_TIMEOUT_MS)

    await expect(p).resolves.toBe(false)
  })

  it('resolves from the faces when the family is already applied', async () => {
    applyFont('m-plus-1')
    // happy-dom never parses the stylesheet, so simulate a parsed one.
    const applied = document.getElementById('app-font') as HTMLLinkElement
    Object.defineProperty(applied, 'sheet', { value: {} })
    stubFonts([{}])

    await expect(loadFont('m-plus-1')).resolves.toBe(true)
  })

  it('keeps waiting for the stylesheet when the same family is re-selected', async () => {
    // While the stylesheet is still downloading, faces.load resolves with
    // no faces; only once it parses do the faces become loadable.
    let parsed = false
    Object.defineProperty(document, 'fonts', {
      value: {
        load: vi.fn(() => Promise.resolve(parsed ? [{}] : [])),
      },
      configurable: true,
    })

    const first = loadFont('m-plus-1')
    const second = loadFont('m-plus-1')
    parsed = true
    link('app-font')?.dispatchEvent(new Event('load'))

    await expect(second).resolves.toBe(true)
    await expect(first).resolves.toBe(true)
  })

  it('applies the timeout to the faces check as well', async () => {
    vi.useFakeTimers()
    Object.defineProperty(document, 'fonts', {
      value: { load: vi.fn(() => new Promise<unknown[]>(() => undefined)) },
      configurable: true,
    })

    const p = loadFont('m-plus-1')
    link('app-font')?.dispatchEvent(new Event('load'))
    await vi.advanceTimersByTimeAsync(FONT_LOAD_TIMEOUT_MS)

    await expect(p).resolves.toBe(false)
  })
})

describe('loadFontPreviews', () => {
  it('requests every Google family once, restricted to the labels and the sample', () => {
    loadFontPreviews('あア漢字 0123')

    const href = link('font-previews')?.getAttribute('href') ?? ''
    expect(href).toContain('family=BIZ+UDGothic:wght@400')
    expect(href.match(/family=/g)?.length).toBe(67)
    expect(href).toContain(encodeURIComponent('あア漢字 0123'))

    loadFontPreviews('あア漢字 0123')
    expect(document.querySelectorAll('#font-previews')).toHaveLength(1)

    loadFontPreviews('AaBb 0123')
    expect(link('font-previews')?.getAttribute('href') ?? '').toContain(
      encodeURIComponent('AaBb 0123'),
    )
    expect(document.querySelectorAll('#font-previews')).toHaveLength(1)
  })
})

describe('CSP', () => {
  it('allows the Google Fonts stylesheet and font hosts', () => {
    const conf = JSON.parse(
      readFileSync(resolve(process.cwd(), 'src-tauri/tauri.conf.json'), 'utf8'),
    )
    const csp: string = conf.app.security.csp

    expect(csp).toMatch(/style-src[^;]*https:\/\/fonts\.googleapis\.com/)
    expect(csp).toMatch(/font-src[^;]*https:\/\/fonts\.gstatic\.com/)
  })
})
