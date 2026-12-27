import { useAppDispatch, useSelector, type RootState } from '@/app/store'
import { useCallback, useEffect, useMemo } from 'react'

import type { PlaylistPages, PlaylistUiState } from '../model/playlistSlice'
import {
  clearSelection,
  setVideoPages,
  togglePart as togglePartAction,
} from '../model/playlistSlice'
import type { Playlist, PlaylistVideo } from '../types'

const partCountOf = (video: PlaylistVideo) =>
  video.parts?.length ?? video.partCount ?? 0

const wholePagesOf = (video: PlaylistVideo): PlaylistPages =>
  video.parts?.map((p) => p.page) ?? 'all'

export type PlaylistSelection = PlaylistUiState & {
  selectedPages: (bvid: string) => ReadonlySet<number> | 'all'
  selectedVideoCount: number
  selectedFileCount: number
  hasWholeVideos: boolean
  isEverythingSelected: boolean
  toggleVideo: (bvid: string) => void
  togglePart: (bvid: string, page: number) => void
  selectAll: () => void
  clear: () => void
}

export function usePlaylistSelection(
  playlist: Playlist | undefined,
  active: boolean,
): PlaylistSelection {
  const dispatch = useAppDispatch()
  const ui = useSelector((state: RootState) => state.playlist)
  const selection = ui.selection

  const selectedPages = useCallback(
    (bvid: string): ReadonlySet<number> | 'all' => {
      const pages = selection[bvid]
      return pages === 'all' ? 'all' : new Set(pages ?? [])
    },
    [selection],
  )
  const selectedVideoCount = useMemo(
    () =>
      Object.values(selection).filter(
        (pages) => pages === 'all' || pages.length > 0,
      ).length,
    [selection],
  )
  // Note: an 'all' selection counts as ONE file — the real part count is
  // unknown until its parts are fetched, so file counts are lower bounds
  // (the *_at_least toast/dialog keys exist for this) (issue #1065).
  const selectedFileCount = useMemo(
    () =>
      Object.values(selection).reduce(
        (sum, pages) => sum + (pages === 'all' ? 1 : pages.length),
        0,
      ),
    [selection],
  )
  const hasWholeVideos = useMemo(
    () => Object.values(selection).some((pages) => pages === 'all'),
    [selection],
  )
  const isWholeSelected = useCallback(
    (video: PlaylistVideo) => {
      const pages = selection[video.bvid]
      return (
        pages === 'all' ||
        (partCountOf(video) > 0 &&
          pages !== undefined &&
          pages.length === partCountOf(video))
      )
    },
    [selection],
  )
  const isEverythingSelected =
    !!playlist &&
    playlist.videos.length > 0 &&
    playlist.videos.every((video) => isWholeSelected(video))

  const toggleVideo = useCallback(
    (bvid: string) => {
      const video = playlist?.videos.find((v) => v.bvid === bvid)
      if (!video) return
      if (isWholeSelected(video)) {
        dispatch(setVideoPages({ bvid, pages: [] }))
        return
      }
      dispatch(setVideoPages({ bvid, pages: wholePagesOf(video) }))
    },
    [playlist, isWholeSelected, dispatch],
  )

  const togglePart = useCallback(
    (bvid: string, page: number) => {
      const video = playlist?.videos.find((v) => v.bvid === bvid)
      dispatch(
        togglePartAction({
          bvid,
          page,
          materialize:
            selection[bvid] === 'all' && video?.parts
              ? video.parts.map((p) => p.page)
              : undefined,
        }),
      )
    },
    [playlist, selection, dispatch],
  )

  const selectAll = useCallback(() => {
    if (!playlist) return
    if (isEverythingSelected) {
      dispatch(clearSelection())
      return
    }
    for (const video of playlist.videos) {
      dispatch(setVideoPages({ bvid: video.bvid, pages: wholePagesOf(video) }))
    }
  }, [playlist, isEverythingSelected, dispatch])

  useEffect(() => {
    if (!active) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !/^a$/i.test(event.key)) return
      const target = event.target as HTMLElement | null
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable
      ) {
        return
      }
      event.preventDefault()
      selectAll()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [active, selectAll])

  const clear = useCallback(() => dispatch(clearSelection()), [dispatch])

  return useMemo(
    () => ({
      ...ui,
      selectedPages,
      selectedVideoCount,
      selectedFileCount,
      hasWholeVideos,
      isEverythingSelected,
      toggleVideo,
      togglePart,
      selectAll,
      clear,
    }),
    [
      ui,
      selectedPages,
      selectedVideoCount,
      selectedFileCount,
      hasWholeVideos,
      isEverythingSelected,
      toggleVideo,
      togglePart,
      selectAll,
      clear,
    ],
  )
}
