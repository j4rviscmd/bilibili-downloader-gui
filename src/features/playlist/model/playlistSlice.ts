import type { RootState } from '@/app/store'
import { videoApi } from '@/features/video/api/videoApi'
import type { QueueTargetSettings } from '@/shared/queue'
import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit'

import { playlistApi } from '../api/playlistApi'
import type { PlaylistRef } from '../types'

export type PlaylistPartsStatus = 'loading' | 'error'

export type PlaylistPages = number[] | 'all'

export type PlaylistSpaceMore = 'idle' | 'loading' | 'error'

export type PlaylistUiState = {
  expanded: string[]
  showAll: string[]
  selection: Record<string, PlaylistPages>
  partsStatus: Record<string, PlaylistPartsStatus>
  spaceMore: PlaylistSpaceMore
  batch: QueueTargetSettings
  generation: number
}

const initialState: PlaylistUiState = {
  expanded: [],
  showAll: [],
  selection: {},
  partsStatus: {},
  spaceMore: 'idle',
  generation: 0,
  batch: {
    videoQuality: null,
    audioQuality: null,
    subtitle: null,
    danmaku: null,
    outputDir: null,
    outputSubdir: null,
  },
}

// Why: playlist listing endpoints carry no per-video pages; fetching every
// video up front costs one view call per video (~1min for a 116-video
// collection), so pages load only when a row is expanded and are merged
// into the cached playlist payload (issue #1065).
export const ensurePlaylistParts = createAsyncThunk<
  number[] | null,
  { ref: PlaylistRef; bvid: string },
  { state: RootState }
>(
  'playlist/ensurePlaylistParts',
  async ({ ref, bvid }, { getState, dispatch }) => {
    const generation = getState().playlist.generation
    const cached =
      playlistApi.endpoints.fetchPlaylist.select(ref)(getState()).data
    const video = cached?.videos.find((v) => v.bvid === bvid)
    if (!video) return null
    if (video.parts) return video.parts.map((p) => p.page)

    dispatch(playlistSlice.actions.setPartsStatus({ bvid, status: 'loading' }))
    try {
      const info = await dispatch(
        videoApi.endpoints.fetchVideoInfo.initiate(bvid, { subscribe: false }),
      ).unwrap()
      dispatch(
        playlistApi.util.updateQueryData('fetchPlaylist', ref, (draft) => {
          const target = draft.videos.find((v) => v.bvid === bvid)
          if (!target) return
          target.parts = info.parts.map((p) => ({
            cid: p.cid,
            page: p.page,
            title: p.part,
            duration: p.duration,
          }))
          target.partCount = info.parts.length
        }),
      )
      if (getState().playlist.generation !== generation) return null
      dispatch(playlistSlice.actions.setPartsStatus({ bvid, status: 'idle' }))
      const pages = info.parts.map((p) => p.page)
      if (getState().playlist.selection[bvid] === 'all') {
        dispatch(playlistSlice.actions.setVideoPages({ bvid, pages }))
      }
      return pages
    } catch {
      if (getState().playlist.generation !== generation) return null
      dispatch(playlistSlice.actions.setPartsStatus({ bvid, status: 'error' }))
      return null
    }
  },
)

export const loadNextSpacePage = createAsyncThunk<
  string[] | null,
  { ref: PlaylistRef },
  { state: RootState }
>('playlist/loadNextSpacePage', async ({ ref }, { getState, dispatch }) => {
  if (getState().playlist.spaceMore === 'loading') return null
  const generation = getState().playlist.generation
  const cached =
    playlistApi.endpoints.fetchPlaylist.select(ref)(getState()).data
  const pn = cached?.nextPage
  if (!cached || pn == null) return null

  dispatch(playlistSlice.actions.setSpaceMore('loading'))
  try {
    const page = await dispatch(
      playlistApi.endpoints.fetchSpacePage.initiate(
        { mid: ref.id, pn },
        { subscribe: false, forceRefetch: true },
      ),
    ).unwrap()
    if (getState().playlist.generation !== generation) return null
    let added: string[] = []
    let committed = false
    dispatch(
      playlistApi.util.updateQueryData('fetchPlaylist', ref, (draft) => {
        if (draft.nextPage !== pn) return
        // Why: uploads are newest-first, so a new upload while paging can shift
        // offsets and repeat a video on the next page; dedupe before appending
        // (e2e-tests/local/playlist.local.e2e.ts).
        const known = new Set(draft.videos.map((v) => v.bvid))
        const fresh = page.videos.filter((v) => !known.has(v.bvid))
        draft.videos = [...draft.videos, ...fresh]
        draft.nextPage = page.nextPage
        added = fresh.map((v) => v.bvid)
        committed = true
      }),
    )
    dispatch(playlistSlice.actions.setSpaceMore('idle'))
    if (!committed) {
      const current =
        playlistApi.endpoints.fetchPlaylist.select(ref)(getState()).data
      const held = new Set(current?.videos.map((v) => v.bvid))
      added = page.videos.filter((v) => held.has(v.bvid)).map((v) => v.bvid)
    }
    for (const bvid of added) {
      dispatch(playlistSlice.actions.setVideoPages({ bvid, pages: 'all' }))
    }
    return added
  } catch {
    if (getState().playlist.generation !== generation) return null
    dispatch(playlistSlice.actions.setSpaceMore('error'))
    return null
  }
})

export const playlistSlice = createSlice({
  name: 'playlist',
  initialState,
  reducers: {
    toggleExpanded(state, action: PayloadAction<string>) {
      const bvid = action.payload
      state.expanded = state.expanded.includes(bvid)
        ? state.expanded.filter((b) => b !== bvid)
        : [...state.expanded, bvid]
    },
    toggleShowAll(state, action: PayloadAction<string>) {
      const bvid = action.payload
      state.showAll = state.showAll.includes(bvid)
        ? state.showAll.filter((b) => b !== bvid)
        : [...state.showAll, bvid]
    },
    togglePart(
      state,
      action: PayloadAction<{
        bvid: string
        page: number
        materialize?: number[]
      }>,
    ) {
      const { bvid, page, materialize } = action.payload
      const current = state.selection[bvid]
      if (current === 'all') {
        if (!materialize) return
        state.selection[bvid] = [...materialize].sort((a, b) => a - b)
      }
      const pages =
        state.selection[bvid] === 'all' ? [] : (state.selection[bvid] ?? [])
      state.selection[bvid] = pages.includes(page)
        ? pages.filter((p) => p !== page)
        : [...pages, page].sort((a, b) => a - b)
    },
    setVideoPages(
      state,
      action: PayloadAction<{ bvid: string; pages: PlaylistPages }>,
    ) {
      const { bvid, pages } = action.payload
      if (pages === 'all') state.selection[bvid] = 'all'
      else if (pages.length === 0) delete state.selection[bvid]
      else state.selection[bvid] = [...pages].sort((a, b) => a - b)
    },
    clearSelection(state) {
      state.selection = {}
    },
    setPartsStatus(
      state,
      action: PayloadAction<{
        bvid: string
        status: PlaylistPartsStatus | 'idle'
      }>,
    ) {
      const { bvid, status } = action.payload
      if (status === 'idle') delete state.partsStatus[bvid]
      else state.partsStatus[bvid] = status
    },
    setSpaceMore(state, action: PayloadAction<PlaylistSpaceMore>) {
      state.spaceMore = action.payload
    },
    setBatch(state, action: PayloadAction<Partial<QueueTargetSettings>>) {
      state.batch = { ...state.batch, ...action.payload }
    },
    pruneSelection(state, action: PayloadAction<readonly string[]>) {
      const keep = new Set(action.payload)
      for (const bvid of Object.keys(state.selection)) {
        if (!keep.has(bvid)) delete state.selection[bvid]
      }
    },
    resetPlaylistUi(
      state,
      action: PayloadAction<{
        outputSubdir: string | null
        videos?: readonly {
          bvid: string
          parts: readonly { page: number }[] | null
        }[]
      }>,
    ) {
      return {
        ...initialState,
        generation: state.generation + 1,
        selection: Object.fromEntries(
          (action.payload.videos ?? []).map(
            (video) =>
              [video.bvid, video.parts?.map((p) => p.page) ?? 'all'] as const,
          ),
        ),
        batch: {
          ...initialState.batch,
          outputSubdir: action.payload.outputSubdir,
        },
      }
    },
  },
})

export const {
  toggleExpanded,
  toggleShowAll,
  togglePart,
  setVideoPages,
  clearSelection,
  setPartsStatus,
  setSpaceMore,
  setBatch,
  pruneSelection,
  resetPlaylistUi,
} = playlistSlice.actions

export default playlistSlice.reducer
