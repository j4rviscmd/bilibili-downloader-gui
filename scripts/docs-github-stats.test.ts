import { describe, expect, it } from 'vitest'

import {
  floorToThousands,
  isInstallerAsset,
  sumInstallerDownloads,
} from '../docs/scripts/fetch-stats.mjs'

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
    expect(sumInstallerDownloads(releases)).toBe(1562)
  })

  it('floors to thousands without overstating', () => {
    expect(floorToThousands(12462)).toBe(12000)
    expect(floorToThousands(999)).toBe(0)
    expect(floorToThousands(1000)).toBe(1000)
  })
})
