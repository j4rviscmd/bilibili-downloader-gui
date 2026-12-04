/**
 * language → <html lang> sync.
 *
 * The per-language font stacks in src/styles/index.css are keyed on
 * `html:lang(...)`, so setupI18n and changeLanguage must mirror the active
 * language onto `document.documentElement.lang` for the UI font to switch at
 * runtime. Guard that contract here (the real i18next singleton is mocked
 * globally in src/test/setup.ts, so this exercises the wrapper, not the
 * library).
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import i18n, { changeLanguage, setupI18n } from './index'

describe('i18n <html lang> sync', () => {
  let originalLang: string

  beforeEach(() => {
    originalLang = document.documentElement.lang
  })

  afterEach(() => {
    document.documentElement.lang = originalLang
  })

  it('changeLanguage mirrors the active language on documentElement.lang', async () => {
    await changeLanguage('zh')
    expect(document.documentElement.lang).toBe('zh')

    await changeLanguage('ja')
    expect(document.documentElement.lang).toBe('ja')
  })

  it('setupI18n mirrors initialLang on documentElement.lang when provided', () => {
    setupI18n('ko')
    expect(document.documentElement.lang).toBe('ko')
  })

  it('setupI18n leaves documentElement.lang untouched when already initialized without initialLang', () => {
    document.documentElement.lang = 'fr'
    setupI18n()
    expect(document.documentElement.lang).toBe('fr')
  })

  describe('when i18n is not yet initialized', () => {
    beforeEach(() => {
      i18n.isInitialized = false
    })

    afterEach(() => {
      i18n.isInitialized = true
    })

    it('setupI18n falls back to en on documentElement.lang', () => {
      document.documentElement.lang = 'fr'
      setupI18n()
      expect(document.documentElement.lang).toBe('en')
    })

    it('setupI18n mirrors initialLang on documentElement.lang', () => {
      setupI18n('ko')
      expect(document.documentElement.lang).toBe('ko')
    })
  })
})
