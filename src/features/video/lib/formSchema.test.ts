import { platform } from '@tauri-apps/plugin-os'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { buildVideoFormSchema1, buildVideoFormSchema2 } from './formSchema'

const t = ((key: string) => key) as never

const parseUrl = (url: string) => buildVideoFormSchema1(t).safeParse({ url })

const issueKeys = (result: ReturnType<typeof parseUrl>) =>
  result.success ? [] : result.error.issues.map((i) => i.message)
const parseTitle = (title: string) =>
  buildVideoFormSchema2(t).safeParse({
    title,
    videoQuality: '',
    audioQuality: '',
  })

describe('buildVideoFormSchema1 — url', () => {
  it.each([
    ['https://www.bilibili.com/video/BV1xx411c7XD'],
    ['https://www.bilibili.com/video/BV1xx411c7Xd?p=2'],
    ['https://www.bilibili.com/bangumi/play/ep3051843'],
    ['https://www.bilibili.com/ja/video/BV18znn6fENL'],
    ['https://www.bilibili.com/en/bangumi/play/ep3051843'],
    ['https://www.bilibili.com/zh-Hans/video/BV1xx411c7XD'],
    ['https://www.bilibili.com/zh-CN/video/BV1xx411c7XD?p=2'],
    ['https://b23.tv/BV1xx411c7XD'],
  ])('accepts %s', (url) => {
    expect(parseUrl(url).success).toBe(true)
  })

  it.each([
    ['https://space.bilibili.com/37737161/lists?sid=587216'],
    ['https://space.bilibili.com/37737161/channel/collectiondetail?sid=587216'],
    ['https://www.bilibili.com/ja/list/BV11V4y1s7zi?sid=587216'],
    ['https://space.bilibili.com/12345'],
    ['https://space.bilibili.com/12345/video'],
    ['https://space.bilibili.com/12345/upload/video'],
  ])('accepts collection, series and upload-list links %s', (url) => {
    expect(parseUrl(url).success).toBe(true)
  })

  it('rejects a 1-character url as invalid (no separate min-length rule)', () => {
    const result = parseUrl('a')
    expect(result.success).toBe(false)
    expect(issueKeys(result)).toContain('validation.video.url.invalid')
  })

  it('rejects a url longer than 1000 characters', () => {
    const result = parseUrl(
      `https://www.bilibili.com/video/${'a'.repeat(1000)}`,
    )
    expect(result.success).toBe(false)
    expect(issueKeys(result)).toContain('validation.video.url.max')
  })

  it('rejects a non-URL string', () => {
    const result = parseUrl('not-a-url')
    expect(result.success).toBe(false)
    expect(issueKeys(result)).toContain('validation.video.url.invalid')
  })

  it('rejects a non-bilibili domain', () => {
    const result = parseUrl('https://example.com/video/BV1xx411c7XD')
    expect(result.success).toBe(false)
    expect(issueKeys(result)).toContain('validation.video.url.domain')
  })

  it('rejects a bilibili path that is neither video nor bangumi', () => {
    const result = parseUrl('https://www.bilibili.com/space/12345')
    expect(result.success).toBe(false)
    expect(issueKeys(result)).toContain('validation.video.url.format')
  })

  it.each([
    ['https://www.bilibili.com/foo/bar/video/BV1xx'],
    ['https://www.bilibili.com/ja/en/video/BV1xx'],
  ])(
    'rejects extra segments before /video/ (single-segment strip only): %s',
    (url) => {
      const result = parseUrl(url)
      expect(result.success).toBe(false)
      expect(issueKeys(result)).toContain('validation.video.url.format')
    },
  )

  it.each([
    ['https://space.bilibili.com/12345/favlist', 'validation.video.url.space'],
    ['https://member.bilibili.com/2', 'validation.video.url.member'],
    ['https://live.bilibili.com/6', 'validation.video.url.live'],
    ['https://au.bilibili.com/123', 'validation.video.url.audio'],
  ])('rejects unsupported hostname %s with a specific key', (url, key) => {
    const result = parseUrl(url)
    expect(result.success).toBe(false)
    expect(issueKeys(result)).toContain(key)
  })

  it.each([
    [
      'https://www.bilibili.com/bangumi/media/md123',
      'validation.video.url.bangumi_list',
    ],
    ['https://www.bilibili.com/cheese/play/ep1', 'validation.video.url.cheese'],
    ['https://www.bilibili.com/audio/au123', 'validation.video.url.audio'],
    ['https://www.bilibili.com/read/cv123', 'validation.video.url.article'],
    ['https://www.bilibili.com/ja/read/cv123', 'validation.video.url.article'],
  ])('rejects unsupported pathname %s with a specific key', (url, key) => {
    const result = parseUrl(url)
    expect(result.success).toBe(false)
    expect(issueKeys(result)).toContain(key)
  })
})

describe('buildVideoFormSchema2 — title (windows)', () => {
  beforeEach(() => {
    vi.mocked(platform).mockReturnValue('windows')
  })

  it('accepts a plain title', () => {
    expect(parseTitle('My Video').success).toBe(true)
  })

  it('rejects a title shorter than 2 characters', () => {
    const result = parseTitle('a')
    expect(result.success).toBe(false)
    expect(
      result.success ? [] : result.error.issues.map((i) => i.message),
    ).toContain('validation.video.title.min')
  })

  it('accepts a title longer than the cap (warn-only; the download enqueue trims)', () => {
    const result = parseTitle('a'.repeat(101))
    expect(result.success).toBe(true)
  })

  it.each(['My:Video', 'My<Video', 'My*Video', 'My?Video', 'My|Video'])(
    'rejects the Windows-forbidden character in %s',
    (title) => {
      const result = parseTitle(title)
      expect(result.success).toBe(false)
      expect(
        result.success ? [] : result.error.issues.map((i) => i.message),
      ).toContain('validation.video.title.invalid_chars')
    },
  )

  it.each(['My Video.', 'My Video '])(
    'rejects the Windows trailing dot/space in %s',
    (title) => {
      const result = parseTitle(title)
      expect(result.success).toBe(false)
    },
  )
})

describe('buildVideoFormSchema2 — title (non-windows)', () => {
  beforeEach(() => {
    vi.mocked(platform).mockReturnValue('macos')
  })

  it('accepts characters that are only invalid on Windows', () => {
    expect(parseTitle('My:Video').success).toBe(true)
    expect(parseTitle('My Video.').success).toBe(true)
  })

  it('still rejects a forward slash', () => {
    const result = parseTitle('My/Video')
    expect(result.success).toBe(false)
    expect(
      result.success ? [] : result.error.issues.map((i) => i.message),
    ).toContain('validation.video.title.invalid_chars')
  })
})
