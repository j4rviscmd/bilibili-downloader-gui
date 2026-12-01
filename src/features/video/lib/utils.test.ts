import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import {
  buildVideoUrl,
  extractContentId,
  extractVideoId,
  normalizeFilename,
} from './utils'

const bvid = fc.stringMatching(/^[a-zA-Z0-9]{1,20}$/)
const epId = fc.stringMatching(/^\d{1,10}$/)
const FORBIDDEN = /[\\/:*?"<>|]/
// Why: built from raw char codes because fc.string cannot produce lone surrogates, which this domain deliberately includes
const anyUtf16 = fc
  .array(fc.integer({ min: 0, max: 0xffff }))
  .map((units) => String.fromCharCode(...units))
// Why: prefixes keep inputs on the regex extraction path; bare random strings are rejected by new URL before extraction runs
const urlInput = fc
  .tuple(
    fc.constantFrom(
      '',
      'https://www.bilibili.com/video/',
      'https://www.bilibili.com/bangumi/play/ep',
    ),
    anyUtf16,
  )
  .map(([prefix, suffix]) => prefix + suffix)

describe('extractContentId', () => {
  it('extracts a bvid from a video URL', () => {
    expect(
      extractContentId('https://www.bilibili.com/video/BV1xx411c7XD'),
    ).toEqual({ type: 'video', id: 'BV1xx411c7XD' })
  })

  it('ignores query parameters when extracting the video id', () => {
    expect(
      extractContentId('https://www.bilibili.com/video/BV1xx411c7XD?p=2&t=10'),
    ).toEqual({ type: 'video', id: 'BV1xx411c7XD' })
  })

  it('extracts a numeric epId from a bangumi URL', () => {
    expect(
      extractContentId('https://www.bilibili.com/bangumi/play/ep3051843'),
    ).toEqual({ type: 'bangumi', epId: '3051843' })
  })

  it('prefers the bangumi match over the video match', () => {
    expect(
      extractContentId('https://www.bilibili.com/bangumi/play/ep1/video/x'),
    ).toEqual({ type: 'bangumi', epId: '1' })
  })

  it('matches regardless of hostname (pathname-only matching)', () => {
    expect(extractContentId('https://example.com/video/BV1xx411c7XD')).toEqual({
      type: 'video',
      id: 'BV1xx411c7XD',
    })
  })

  // Note: extractContentId needs no locale stripping of its own — its
  // regexes match mid-path, so /{locale}/ prefixes pass through
  // (parity with the locale strip in formSchema.ts superRefine).
  it('extracts through a locale path prefix (/ja/, /en/)', () => {
    expect(
      extractContentId('https://www.bilibili.com/ja/video/BV18znn6fENL'),
    ).toEqual({ type: 'video', id: 'BV18znn6fENL' })
    expect(
      extractContentId('https://www.bilibili.com/en/bangumi/play/ep3051843'),
    ).toEqual({ type: 'bangumi', epId: '3051843' })
  })

  it('returns null for a URL without video/bangumi segments', () => {
    expect(extractContentId('https://www.bilibili.com/space/12345')).toBeNull()
  })

  it('returns null for an invalid URL string', () => {
    expect(extractContentId('not-a-url')).toBeNull()
    expect(extractContentId('')).toBeNull()
  })

  it('reads the video id back from any buildVideoUrl output', () => {
    fc.assert(
      fc.property(bvid, fc.integer(), (id, page) => {
        expect(extractContentId(buildVideoUrl(id, page))).toEqual({
          type: 'video',
          id,
        })
      }),
    )
  })

  it('reads a bangumi episode id back for any numeric epId', () => {
    fc.assert(
      fc.property(epId, (id) => {
        expect(
          extractContentId(`https://www.bilibili.com/bangumi/play/ep${id}`),
        ).toEqual({ type: 'bangumi', epId: id })
      }),
    )
  })

  it('never throws and only returns well-formed ids for any input', () => {
    fc.assert(
      fc.property(urlInput, (url) => {
        const out = extractContentId(url)
        if (out === null) return
        if (out.type === 'bangumi') {
          expect(out.epId).toMatch(/^\d+$/)
        } else {
          expect(out.id).toMatch(/^[a-zA-Z0-9]+$/)
        }
      }),
    )
  })
})

describe('extractVideoId', () => {
  it('extracts the id after /video/', () => {
    expect(extractVideoId('https://www.bilibili.com/video/BV1xx411c7XD')).toBe(
      'BV1xx411c7XD',
    )
  })

  it('returns null when there is no /video/ segment', () => {
    expect(
      extractVideoId('https://www.bilibili.com/bangumi/play/ep1'),
    ).toBeNull()
  })

  it('is a plain regex over the string (no URL parsing)', () => {
    expect(extractVideoId('/video/BV1abc')).toBe('BV1abc')
  })

  it('round-trips the video id for any page number', () => {
    fc.assert(
      fc.property(bvid, fc.integer(), (id, page) => {
        expect(extractVideoId(buildVideoUrl(id, page))).toBe(id)
      }),
    )
  })
})

describe('normalizeFilename', () => {
  it('lowercases and trims', () => {
    expect(normalizeFilename('  My Video ')).toBe('my video')
  })

  it('strips every forbidden character', () => {
    expect(normalizeFilename('My:Video<Part>1?')).toBe('myvideopart1')
  })

  it('strips backslashes and forward slashes', () => {
    expect(normalizeFilename('a\\b/c')).toBe('abc')
  })

  it('strips every forbidden character from any input', () => {
    fc.assert(
      fc.property(fc.string(), (name) => {
        expect(normalizeFilename(name)).not.toMatch(FORBIDDEN)
      }),
    )
  })

  it('ignores case for any input', () => {
    fc.assert(
      fc.property(fc.string(), (name) => {
        expect(normalizeFilename(name)).toBe(
          normalizeFilename(name.toLowerCase()),
        )
      }),
    )
  })
})

describe('buildVideoUrl', () => {
  it('omits the page query for page 1', () => {
    expect(buildVideoUrl('BV1xx411c7XD', 1)).toBe(
      'https://www.bilibili.com/video/BV1xx411c7XD',
    )
  })

  it('appends ?p=N for pages after the first', () => {
    expect(buildVideoUrl('BV1xx411c7XD', 3)).toBe(
      'https://www.bilibili.com/video/BV1xx411c7XD?p=3',
    )
  })
})
