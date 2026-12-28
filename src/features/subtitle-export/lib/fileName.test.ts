import { describe, expect, it } from 'vitest'

import { buildSubtitleFileName } from './fileName'

describe('buildSubtitleFileName', () => {
  it('appends the language code and .srt to the default title', () => {
    expect(buildSubtitleFileName('タイトル P1', 'zh-CN')).toBe(
      'タイトル P1.zh-CN.srt',
    )
  })

  it('keeps AI and regional language codes intact', () => {
    expect(buildSubtitleFileName('T', 'ai-zh')).toBe('T.ai-zh.srt')
    expect(buildSubtitleFileName('T', 'es-419')).toBe('T.es-419.srt')
  })
  it('replaces characters the backend rejects and Windows forbids', () => {
    expect(buildSubtitleFileName('T\\clip:x*y?', 'en')).toBe(
      'T-clip-x-y-.en.srt',
    )
  })
})
