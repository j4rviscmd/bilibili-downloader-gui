import { describe, expect, it } from 'vitest'
import { extractPageFromUrl } from './extractPageFromUrl'

describe('extractPageFromUrl', () => {
  it('defaults to 1 without a p parameter', () => {
    expect(extractPageFromUrl('https://www.bilibili.com/video/BV1xx')).toBe(1)
  })

  it('reads ?p= and &p= values', () => {
    expect(extractPageFromUrl('https://www.bilibili.com/video/BV1xx?p=3')).toBe(
      3,
    )
    expect(
      extractPageFromUrl('https://www.bilibili.com/video/BV1xx?a=1&p=2'),
    ).toBe(2)
  })

  it('ignores non-numeric p values', () => {
    expect(
      extractPageFromUrl('https://www.bilibili.com/video/BV1xx?p=abc'),
    ).toBe(1)
  })
})
