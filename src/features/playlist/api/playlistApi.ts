import { tauriBaseQuery } from '@/app/store/tauriBaseQuery'
import { createApi } from '@reduxjs/toolkit/query/react'

import type { Playlist, PlaylistRef, SpacePage } from '../types'

export const playlistApi = createApi({
  reducerPath: 'playlistApi',
  baseQuery: tauriBaseQuery,
  endpoints: (builder) => ({
    fetchPlaylist: builder.query<Playlist, PlaylistRef>({
      query: (ref) => ({ command: 'fetch_playlist', args: { playlist: ref } }),
      // Why: ensurePlaylistParts merges lazily fetched pages into this
      // cache entry; a short retention would drop them and force a full
      // refetch on returning to the playlist (issue #1065).
      keepUnusedDataFor: 3600,
    }),
    fetchSpacePage: builder.query<SpacePage, { mid: number; pn: number }>({
      query: ({ mid, pn }) => ({
        command: 'fetch_space_page',
        args: { mid, pn },
      }),
    }),
  }),
})

export const { useFetchPlaylistQuery, useLazyFetchPlaylistQuery } = playlistApi
