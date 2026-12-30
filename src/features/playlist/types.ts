import type { PlaylistRef } from '@/shared/lib/playlistUrl'

export type { PlaylistRef }

export type PlaylistPart = {
  cid: number
  page: number
  title: string
  duration: number
}

export type PlaylistVideo = {
  bvid: string
  aid: number
  title: string
  cover: string
  duration: number
  pubdate: number | null
  viewCount: number | null
  partCount: number | null
  parts: PlaylistPart[] | null
}

export type PlaylistOwner = {
  mid: number
  name: string
  face: string
}

export type Playlist = {
  kind: 'season' | 'series' | 'space'
  id: number
  title: string
  cover: string | null
  description: string | null
  owner: PlaylistOwner | null
  pubdate: number | null
  total: number
  videos: PlaylistVideo[]
  nextPage: number | null
}

export type SpacePage = {
  total: number
  videos: PlaylistVideo[]
  nextPage: number | null
}
