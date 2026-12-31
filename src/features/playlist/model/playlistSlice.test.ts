import { store } from '@/app/store'
import { afterEach, describe, expect, it } from 'vitest'

import {
  clearSelection,
  pruneSelection,
  resetPlaylistUi,
  setBatch,
  setPartsStatus,
  setVideoPages,
  toggleExpanded,
  togglePart,
  toggleShowAll,
} from './playlistSlice'

const reset = () => store.dispatch(resetPlaylistUi({ outputSubdir: null }))

describe('playlistSlice', () => {
  afterEach(reset)

  it('clearSelection empties the selection only', () => {
    store.dispatch(setBatch({ videoQuality: '64' }))
    store.dispatch(setVideoPages({ bvid: 'BV1', pages: [1, 2] }))
    store.dispatch(clearSelection())
    expect(store.getState().playlist.selection).toEqual({})
    expect(store.getState().playlist.batch.videoQuality).toBe('64')
  })

  it('togglePart adds and removes a page in ascending order', () => {
    store.dispatch(togglePart({ bvid: 'BV1', page: 3 }))
    store.dispatch(togglePart({ bvid: 'BV1', page: 1 }))
    expect(store.getState().playlist.selection.BV1).toEqual([1, 3])
    store.dispatch(togglePart({ bvid: 'BV1', page: 3 }))
    expect(store.getState().playlist.selection.BV1).toEqual([1])
  })

  it('toggleShowAll adds and removes a video', () => {
    store.dispatch(toggleShowAll('BV1'))
    store.dispatch(toggleShowAll('BV2'))
    expect(store.getState().playlist.showAll).toEqual(['BV1', 'BV2'])
    store.dispatch(toggleShowAll('BV1'))
    expect(store.getState().playlist.showAll).toEqual(['BV2'])
  })

  it('setVideoPages with no pages drops the selection entry', () => {
    store.dispatch(setVideoPages({ bvid: 'BV1', pages: [3, 1] }))
    expect(store.getState().playlist.selection.BV1).toEqual([1, 3])
    store.dispatch(setVideoPages({ bvid: 'BV1', pages: [] }))
    expect(store.getState().playlist.selection).not.toHaveProperty('BV1')
  })

  it('setVideoPages stores a whole-video selection and togglePart leaves it alone', () => {
    store.dispatch(setVideoPages({ bvid: 'BV1', pages: 'all' }))
    expect(store.getState().playlist.selection.BV1).toBe('all')
    store.dispatch(togglePart({ bvid: 'BV1', page: 1 }))
    expect(store.getState().playlist.selection.BV1).toBe('all')
    store.dispatch(clearSelection())
    expect(store.getState().playlist.selection).toEqual({})
  })

  it('setPartsStatus sets an error and clears it back to idle', () => {
    store.dispatch(setPartsStatus({ bvid: 'BV1', status: 'loading' }))
    expect(store.getState().playlist.partsStatus.BV1).toBe('loading')
    store.dispatch(setPartsStatus({ bvid: 'BV1', status: 'error' }))
    expect(store.getState().playlist.partsStatus.BV1).toBe('error')
    store.dispatch(setPartsStatus({ bvid: 'BV1', status: 'idle' }))
    expect(store.getState().playlist.partsStatus).toEqual({})
  })

  it('resetPlaylistUi selects every video, whole when its parts are unknown', () => {
    store.dispatch(
      resetPlaylistUi({
        outputSubdir: '合集',
        videos: [
          { bvid: 'BV1', parts: [{ page: 1 }, { page: 2 }] },
          { bvid: 'BV2', parts: null },
        ],
      }),
    )
    expect(store.getState().playlist.selection).toEqual({
      BV1: [1, 2],
      BV2: 'all',
    })
  })

  it('resetPlaylistUi bumps the generation counter', () => {
    const before = store.getState().playlist.generation
    store.dispatch(resetPlaylistUi({ outputSubdir: null }))
    expect(store.getState().playlist.generation).toBe(before + 1)
  })

  it('togglePart materializes an all selection from known parts before toggling', () => {
    store.dispatch(setVideoPages({ bvid: 'BV1', pages: 'all' }))
    store.dispatch(togglePart({ bvid: 'BV1', page: 2, materialize: [3, 1, 2] }))
    expect(store.getState().playlist.selection.BV1).toEqual([1, 3])
  })

  it('pruneSelection drops videos absent from the refreshed playlist', () => {
    store.dispatch(setBatch({ videoQuality: '16' }))
    store.dispatch(setVideoPages({ bvid: 'BV1', pages: [1] }))
    store.dispatch(setVideoPages({ bvid: 'BV2', pages: 'all' }))
    store.dispatch(pruneSelection(['BV2', 'BV3']))
    expect(store.getState().playlist.selection).toEqual({ BV2: 'all' })
    expect(store.getState().playlist.batch.videoQuality).toBe('16')
  })

  it('resetPlaylistUi clears UI state and seeds the batch subfolder', () => {
    store.dispatch(toggleExpanded('BV1'))
    store.dispatch(setVideoPages({ bvid: 'BV1', pages: 'all' }))
    store.dispatch(setPartsStatus({ bvid: 'BV1', status: 'error' }))
    store.dispatch(resetPlaylistUi({ outputSubdir: '合集' }))
    const state = store.getState().playlist
    expect(state.expanded).toEqual([])
    expect(state.selection).toEqual({})
    expect(state.partsStatus).toEqual({})
    expect(state.batch).toEqual({
      videoQuality: null,
      audioQuality: null,
      subtitle: null,
      danmaku: null,
      outputDir: null,
      outputSubdir: '合集',
    })
  })
})
