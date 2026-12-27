import { describe, expect, it } from 'vitest'

import {
  buildPlaylistUrl,
  extractPlaylistRef,
  stripLocalePrefix,
} from './playlistUrl'

describe('extractPlaylistRef', () => {
  it.each([
    [
      'https://space.bilibili.com/37737161/lists?sid=587216',
      { kind: 'auto', id: 587216, mid: 37737161 },
    ],
    [
      'https://space.bilibili.com/39665558/lists?sid=534501&type=series',
      { kind: 'series', id: 534501, mid: 39665558 },
    ],
    [
      'https://space.bilibili.com/37737161/lists?sid=587216&type=series',
      { kind: 'series', id: 587216, mid: 37737161 },
    ],
    [
      'https://space.bilibili.com/en-US/37737161/lists?sid=587216',
      { kind: 'auto', id: 587216, mid: 37737161 },
    ],
    [
      'https://www.bilibili.com/zh-Hans/list/BV11V4y1s7zi?sid=587216&type=series',
      { kind: 'series', id: 587216, bvid: 'BV11V4y1s7zi' },
    ],
    [
      'https://space.bilibili.com/37737161/channel/collectiondetail?sid=587216&spm_id_from=333.788.0.0',
      { kind: 'season', id: 587216, mid: 37737161 },
    ],
    [
      'https://space.bilibili.com/39665558/channel/seriesdetail?sid=534501',
      { kind: 'series', id: 534501, mid: 39665558 },
    ],
    [
      'https://space.bilibili.com/39665558/lists/534501?type=series',
      { kind: 'series', id: 534501, mid: 39665558 },
    ],
    [
      'https://space.bilibili.com/37737161/lists/587216',
      { kind: 'auto', id: 587216, mid: 37737161 },
    ],
    [
      'https://www.bilibili.com/list/BV11V4y1s7zi?sid=587216',
      { kind: 'auto', id: 587216, bvid: 'BV11V4y1s7zi' },
    ],
    [
      'https://www.bilibili.com/ja/list/BV11V4y1s7zi?sid=587216',
      { kind: 'auto', id: 587216, bvid: 'BV11V4y1s7zi' },
    ],
    [
      'https://space.bilibili.com/ja/37737161/lists?sid=587216',
      { kind: 'auto', id: 587216, mid: 37737161 },
    ],
  ])('parses %s', (url, expected) => {
    expect(extractPlaylistRef(url)).toEqual(expected)
  })

  it.each([
    'https://space.bilibili.com/37737161',
    'https://space.bilibili.com/37737161/video',
    'https://www.bilibili.com/video/BV11V4y1s7zi',
    'https://www.bilibili.com/list/BV11V4y1s7zi',
    'https://www.bilibili.com/list/BV11V4y1s7zi?sid=abc',
    'https://space.bilibili.com/37737161/lists',
    'https://space.bilibili.com/37737161/lists?sid=-1',
    'https://space.bilibili.com/37737161/channel/collectiondetail?sid=abc',
    'https://b23.tv/BV11V4y1s7zi',
    'not a url',
  ])('returns null for %s', (url) => {
    expect(extractPlaylistRef(url)).toBeNull()
  })

  it('builds the space list url when the uploader is known', () => {
    expect(buildPlaylistUrl({ id: 587216, mid: 37737161 })).toBe(
      'https://space.bilibili.com/37737161/lists?sid=587216',
    )
  })

  it('falls back to the player list url without an uploader', () => {
    expect(buildPlaylistUrl({ id: 587216 }, 'BV11V4y1s7zi')).toBe(
      'https://www.bilibili.com/list/BV11V4y1s7zi?sid=587216',
    )
    expect(buildPlaylistUrl({ id: 587216, mid: null }, 'BV11V4y1s7zi')).toBe(
      'https://www.bilibili.com/list/BV11V4y1s7zi?sid=587216',
    )
  })

  it('strips only one locale prefix at the start of the path', () => {
    expect(stripLocalePrefix('/ja/video/BV1')).toBe('/video/BV1')
    expect(stripLocalePrefix('/zh-Hans/list/BV1')).toBe('/list/BV1')
    expect(stripLocalePrefix('/video/BV1')).toBe('/video/BV1')
    expect(stripLocalePrefix('/ja/ja/video')).toBe('/ja/video')
  })
})
