import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  applyReleaseSummary,
  buildStats,
  fetchReleases,
  fetchReleaseSummary,
  floorToThousands,
  isInstallerAsset,
  sumInstallerDownloads,
} from '../docs/src/lib/stats'

const releases = [
  {
    tag_name: 'v2',
    assets: [
      { name: 'app_Windows_x64-setup.exe', download_count: 1200 },
      { name: 'app_Windows_x64-setup.exe.sig', download_count: 50 },
      { name: 'latest.json', download_count: 9999 },
      { name: 'app_macOS_arm64.dmg', download_count: 300 },
    ],
  },
  {
    tag_name: 'v1',
    assets: [{ name: 'app_Linux_x64.deb', download_count: 62 }],
  },
  { tag_name: 'v0', assets: [{ name: 'notes.txt', download_count: 7 }] },
]

const page = (n) => ({
  ok: true,
  json: async () =>
    Array.from({ length: n }, (_, i) => ({ tag_name: `v${i}`, assets: [] })),
})

const firstPage = (link) => ({
  ok: true,
  headers: { get: (name) => (name === 'Link' ? link : null) },
  json: async () => [releases[0]],
})

afterEach(() => vi.unstubAllGlobals())

describe('docs fetch-stats', () => {
  it('counts installer packages only', () => {
    for (const name of [
      'latest.json',
      'bilibili-downloader-gui_Windows_x64-setup.exe.sig',
      'bilibili-downloader-gui_1.81.0_amd64.AppImage.sig',
      'bilibili-downloader-gui_macOS_arm64.app.tar.gz',
    ]) {
      expect(isInstallerAsset(name), name).toBe(false)
    }
    for (const name of [
      'bilibili-downloader-gui_Windows_x64-setup.exe',
      'bilibili-downloader-gui_macOS_arm64.dmg',
      'bilibili-downloader-gui_Linux_x64.deb',
      'bilibili-downloader-gui_Linux_x64.AppImage',
      'bilibili-downloader-gui_Windows_x64-light.zip',
      'bilibili-downloader-gui_Windows_x64.msi',
    ]) {
      expect(isInstallerAsset(name), name).toBe(true)
    }
  })

  it('sums installer downloads across releases and skips the rest', () => {
    expect(sumInstallerDownloads(releases)).toBe(1562)
  })

  it('floors to thousands without overstating', () => {
    expect(floorToThousands(12462)).toBe(12000)
    expect(floorToThousands(999)).toBe(0)
    expect(floorToThousands(1000)).toBe(1000)
  })

  it('pages through the releases until a short page', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(page(100))
      .mockResolvedValueOnce(page(48))
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchReleases()).toHaveLength(148)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls[0]).toContain('per_page=100&page=1')
    expect(urls[1]).toContain('per_page=100&page=2')
  })

  it('stops after five full pages', async () => {
    const fetchMock = vi.fn().mockResolvedValue(page(100))
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchReleases()).toHaveLength(500)
    expect(fetchMock).toHaveBeenCalledTimes(5)
  })

  it('throws on a non-OK response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 403 }),
    )
    await expect(fetchReleases()).rejects.toThrow('GitHub API responded 403')
  })

  it('buildStats shapes the tile numbers', () => {
    const stats = buildStats(releases)
    expect(stats).toMatchObject({
      source: 'live',
      installerDownloads: 1562,
      releases: 3,
      latestTag: 'v2',
    })
    expect(new Date(stats.fetchedAt).toString()).not.toBe('Invalid Date')
  })

  it('reads the release count from the Link header', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        firstPage(
          '<https://api.github.com/repositories/1/releases?per_page=1&page=2>; rel="next", ' +
            '<https://api.github.com/repositories/1/releases?per_page=1&page=148>; rel="last"',
        ),
      )
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchReleaseSummary()).toEqual({
      latestTag: 'v2',
      releases: 148,
    })
    expect(String(fetchMock.mock.calls[0][0])).toContain('per_page=1&page=1')
  })

  it('counts the page itself when there is no Link header', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(firstPage(null)))
    expect(await fetchReleaseSummary()).toEqual({
      latestTag: 'v2',
      releases: 1,
    })
  })

  it('throws on a non-OK summary response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 403 }),
    )
    await expect(fetchReleaseSummary()).rejects.toThrow(
      'GitHub API responded 403',
    )
  })

  it('applyReleaseSummary writes the two tile values', () => {
    document.body.innerHTML =
      '<span data-stat-value="releases"></span>' +
      '<span data-stat-value="latest"></span>'
    applyReleaseSummary(document.body, { latestTag: 'v2', releases: 148 }, 'ja')
    const text = (name) =>
      document.querySelector(`[data-stat-value="${name}"]`)?.textContent
    expect(text('releases')).toBe('148')
    expect(text('latest')).toBe('v2')
  })

  it('applyReleaseSummary formats the release count for the page language', () => {
    const render = (lang) => {
      document.body.innerHTML = '<span data-stat-value="releases"></span>'
      applyReleaseSummary(
        document.body,
        { latestTag: 'v2', releases: 1234 },
        lang,
      )
      return document.querySelector('[data-stat-value="releases"]')?.textContent
    }
    expect(render('en')).toBe('1,234')
    // Note: es groups only from 10,000 (CLDR minimumGroupingDigits = 2), so
    // 1234 renders ungrouped — expected, not a bug to fix
    expect(render('es')).toBe('1234')
  })
})
