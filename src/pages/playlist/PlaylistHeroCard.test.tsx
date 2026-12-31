import type { Playlist } from '@/features/playlist'
import { renderWithProviders } from '@/test/test-utils'
import { openUrl } from '@tauri-apps/plugin-opener'
import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import PlaylistHeroCard from './PlaylistHeroCard'

const playlist: Playlist = {
  kind: 'season',
  id: 587216,
  title: '合集·拾枝杂谈',
  cover: null,
  description: '除教程视频外其他的视频，均在此。',
  owner: { mid: 37737161, name: '青空の霞光', face: 'https://f/u.jpg' },
  pubdate: 1694682652,
  total: 2,
  nextPage: null,
  videos: [60, 67].map((duration, i) => ({
    bvid: `BV${i + 1}`,
    aid: i + 1,
    title: `v${i + 1}`,
    cover: 'c',
    duration,
    pubdate: null,
    viewCount: 1,
    partCount: 1,
    parts: [{ cid: i + 1, page: 1, title: 'P1', duration }],
  })),
}

describe('PlaylistHeroCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  it('renders kind, count and total duration', () => {
    renderWithProviders(<PlaylistHeroCard playlist={playlist} />)

    expect(screen.getByRole('heading')).toHaveTextContent('合集·拾枝杂谈')
    expect(screen.getByText('playlist.kind_season')).toBeInTheDocument()
    expect(screen.getByText('playlist.video_count')).toBeInTheDocument()
    expect(screen.getByText('playlist.total_duration')).toBeInTheDocument()
    expect(screen.getByText('青空の霞光')).toBeInTheDocument()
  })

  it('opens the space list url when the owner is known', () => {
    renderWithProviders(<PlaylistHeroCard playlist={playlist} />)
    fireEvent.click(
      screen.getByRole('button', { name: 'search.open_in_browser' }),
    )
    expect(openUrl).toHaveBeenCalledWith(
      'https://space.bilibili.com/37737161/lists?sid=587216',
    )
  })

  it('falls back to the player list url without an owner', () => {
    renderWithProviders(
      <PlaylistHeroCard playlist={{ ...playlist, owner: null }} />,
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'search.open_in_browser' }),
    )
    expect(openUrl).toHaveBeenCalledWith(
      'https://www.bilibili.com/list/BV1?sid=587216',
    )
  })

  it('labels a series with the series kind', () => {
    renderWithProviders(
      <PlaylistHeroCard playlist={{ ...playlist, kind: 'series' }} />,
    )
    expect(screen.getByText('playlist.kind_series')).toBeInTheDocument()
  })

  it('labels uploads with the uploads kind and opens the uploader video url', () => {
    renderWithProviders(
      <PlaylistHeroCard
        playlist={{
          ...playlist,
          kind: 'space',
          id: 42,
          pubdate: null,
          owner: { mid: 42, name: 'uploader', face: 'https://f/u.jpg' },
        }}
      />,
    )
    expect(screen.getByText('playlist.kind_space')).toBeInTheDocument()
    expect(screen.queryByText('playlist.kind_season')).not.toBeInTheDocument()
    expect(
      screen.queryByText('playlist.total_duration'),
    ).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'search.open_in_browser' }),
    )
    expect(openUrl).toHaveBeenCalledWith('https://space.bilibili.com/42/video')
  })
})
