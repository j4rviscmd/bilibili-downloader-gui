import { store, useSelector } from '@/app/store'
import { playlistApi } from '@/features/playlist/api/playlistApi'
import type { Playlist } from '@/features/playlist/types'
import { videoApi } from '@/features/video/api/videoApi'
import type { Video } from '@/features/video/types'
import { mockInvoke, renderHookWithStore } from '@/test/test-utils'
import { act, fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ensurePlaylistParts,
  resetPlaylistUi,
  setVideoPages,
} from '../model/playlistSlice'
import { usePlaylistSelection } from './usePlaylistSelection'
// Manual deferred: tsconfig lib < es2024 has no Promise.withResolvers.
function deferredVideo() {
  let resolve!: (v: Video) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<Video>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const ref = { kind: 'auto' as const, id: 587216, mid: 37737161 }

function playlistFixture(
  count: number,
  parts: number[] | null = null,
): Playlist {
  return {
    kind: 'season',
    id: 587216,
    title: 'c',
    cover: null,
    description: null,
    owner: null,
    pubdate: null,
    total: count,
    nextPage: null,
    videos: Array.from({ length: count }, (_, i) => ({
      bvid: `BV${i + 1}`,
      aid: i + 1,
      title: `v${i + 1}`,
      cover: 'c',
      duration: 60,
      pubdate: null,
      viewCount: 1,
      partCount: parts ? parts.length : null,
      parts: parts
        ? parts.map((page) => ({
            cid: page * 100,
            page,
            title: `P${page}`,
            duration: 60,
          }))
        : null,
    })),
  }
}

function videoFixture(parts: number): Video {
  return {
    title: 'v',
    bvid: 'BV1',
    isLimitedQuality: false,
    contentType: 'video',
    parts: Array.from({ length: parts }, (_, i) => ({
      part: `Part ${i + 1}`,
      defaultTitle: `v - Part ${i + 1}`,
      page: i + 1,
      cid: (i + 1) * 100,
      duration: 60,
      videoQualities: [],
      audioQualities: [],
      thumbnail: { url: 'u' },
      subtitles: [],
    })),
  }
}

async function seed(playlist: Playlist) {
  await store.dispatch(
    playlistApi.util.upsertQueryData('fetchPlaylist', ref, playlist),
  )
  store.dispatch(resetPlaylistUi({ outputSubdir: null }))
}

function renderSelection(active = true) {
  return renderHookWithStore(() => {
    const { data } = useSelector(
      playlistApi.endpoints.fetchPlaylist.select(ref),
    )
    return usePlaylistSelection(data, active)
  })
}

const storedSelection = () => store.getState().playlist.selection

describe('usePlaylistSelection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    store.dispatch(videoApi.util.resetApiState())
  })

  afterEach(() => {
    store.dispatch(resetPlaylistUi({ outputSubdir: null }))
  })

  it('toggleVideo selects the whole video without fetching when parts are unknown', async () => {
    await seed(playlistFixture(2))
    const { result } = renderSelection()

    act(() => result.current.toggleVideo('BV1'))

    expect(storedSelection()).toEqual({ BV1: 'all' })
    expect(result.current.selectedPages('BV1')).toBe('all')
    expect(result.current.selectedVideoCount).toBe(1)
    expect(result.current.selectedFileCount).toBe(1)
    expect(result.current.hasWholeVideos).toBe(true)
    expect(result.current.isEverythingSelected).toBe(false)
    expect(mockInvoke).not.toHaveBeenCalled()

    act(() => result.current.toggleVideo('BV1'))
    expect(storedSelection()).toEqual({})
    expect(result.current.hasWholeVideos).toBe(false)
  })

  it('toggleVideo clears a fully selected video without refetching', async () => {
    await seed(playlistFixture(1, [1, 2]))
    const { result } = renderSelection()

    act(() => result.current.toggleVideo('BV1'))
    expect(result.current.selectedFileCount).toBe(2)
    act(() => result.current.toggleVideo('BV1'))
    expect(result.current.selectedFileCount).toBe(0)
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('toggleVideo selects every part when only some are selected', async () => {
    await seed(playlistFixture(1, [1, 2]))
    const { result } = renderSelection()

    act(() => result.current.togglePart('BV1', 1))
    expect(result.current.selectedFileCount).toBe(1)
    act(() => result.current.toggleVideo('BV1'))
    expect(result.current.selectedFileCount).toBe(2)
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('turns a whole-video selection into explicit pages once the parts arrive', async () => {
    await seed(playlistFixture(1))
    const { result } = renderSelection()
    act(() => result.current.toggleVideo('BV1'))
    mockInvoke.mockResolvedValue(videoFixture(3))

    await act(() => store.dispatch(ensurePlaylistParts({ ref, bvid: 'BV1' })))

    expect(storedSelection()).toEqual({ BV1: [1, 2, 3] })
    expect(result.current.selectedFileCount).toBe(3)
    expect(result.current.hasWholeVideos).toBe(false)
    expect(result.current.isEverythingSelected).toBe(true)
  })

  it('selectAll selects whole videos without fetching parts', async () => {
    await seed(playlistFixture(3))
    const { result } = renderSelection()

    act(() => result.current.selectAll())

    expect(storedSelection()).toEqual({ BV1: 'all', BV2: 'all', BV3: 'all' })
    expect(result.current.isEverythingSelected).toBe(true)
    expect(result.current.selectedVideoCount).toBe(3)
    expect(result.current.selectedFileCount).toBe(3)
    expect(mockInvoke).not.toHaveBeenCalled()

    act(() => result.current.selectAll())
    expect(storedSelection()).toEqual({})
  })

  it('toggles select-all with Ctrl+A unless a text field is focused', async () => {
    await seed(playlistFixture(2, [1, 2]))
    const { result } = renderSelection()

    act(() => {
      fireEvent.keyDown(window, { key: 'a', ctrlKey: true })
    })
    expect(result.current.selectedFileCount).toBe(4)

    const field = document.createElement('input')
    document.body.appendChild(field)
    act(() => {
      fireEvent.keyDown(field, { key: 'a', ctrlKey: true })
    })
    expect(result.current.selectedFileCount).toBe(4)
    field.remove()
  })

  it('keeps the same selection object across unrelated rerenders', async () => {
    await seed(playlistFixture(2, [1, 2]))
    const { result, rerender } = renderSelection()

    const first = result.current
    rerender()

    expect(result.current).toBe(first)
  })

  it('retries a failed parts fetch on the next press', async () => {
    await seed(playlistFixture(1))
    let failing = true
    mockInvoke.mockImplementation(() =>
      failing
        ? Promise.reject('ERR::RATE_LIMITED')
        : Promise.resolve(videoFixture(2)),
    )

    await act(() => store.dispatch(ensurePlaylistParts({ ref, bvid: 'BV1' })))
    expect(store.getState().playlist.partsStatus).toEqual({ BV1: 'error' })

    failing = false
    await act(() => store.dispatch(ensurePlaylistParts({ ref, bvid: 'BV1' })))

    expect(mockInvoke).toHaveBeenCalledTimes(2)
    expect(store.getState().playlist.partsStatus).toEqual({})
    expect(storedSelection()).toEqual({})
  })

  it('togglePart materializes a whole-video selection once parts are known', async () => {
    await seed(playlistFixture(1, [1, 2]))
    const { result } = renderSelection()
    act(() => {
      store.dispatch(setVideoPages({ bvid: 'BV1', pages: 'all' }))
    })

    act(() => result.current.togglePart('BV1', 1))

    expect(storedSelection()).toEqual({ BV1: [2] })
    expect(result.current.selectedFileCount).toBe(1)
  })

  it('togglePart leaves a whole-video selection alone while parts are unknown', async () => {
    await seed(playlistFixture(1))
    const { result } = renderSelection()
    act(() => {
      store.dispatch(setVideoPages({ bvid: 'BV1', pages: 'all' }))
    })

    act(() => result.current.togglePart('BV1', 1))

    expect(storedSelection()).toEqual({ BV1: 'all' })
  })

  it('ignores a stale parts fetch that succeeds after the playlist changed', async () => {
    await seed(playlistFixture(1))
    const { promise, resolve } = deferredVideo()
    mockInvoke.mockImplementation(() => promise)
    const thunk = store.dispatch(ensurePlaylistParts({ ref, bvid: 'BV1' }))
    store.dispatch(
      resetPlaylistUi({
        outputSubdir: null,
        videos: [{ bvid: 'BV1', parts: null }],
      }),
    )

    await act(async () => {
      resolve(videoFixture(3))
      await thunk.unwrap()
    })

    expect(store.getState().playlist.partsStatus).toEqual({})
    expect(storedSelection()).toEqual({ BV1: 'all' })
    const cached = playlistApi.endpoints.fetchPlaylist.select(ref)(
      store.getState(),
    ).data
    expect(cached?.videos[0]?.parts).toHaveLength(3)
  })

  it('ignores a stale parts fetch that fails after the playlist changed', async () => {
    await seed(playlistFixture(1))
    const { promise, reject } = deferredVideo()
    mockInvoke.mockImplementation(() => promise)
    const thunk = store.dispatch(ensurePlaylistParts({ ref, bvid: 'BV1' }))
    store.dispatch(
      resetPlaylistUi({
        outputSubdir: null,
        videos: [{ bvid: 'BV1', parts: null }],
      }),
    )

    await act(async () => {
      reject('ERR::RATE_LIMITED')
      await thunk.unwrap().catch(() => {})
    })

    expect(store.getState().playlist.partsStatus).toEqual({})
  })

  it('ignores Ctrl+A while the playlist route is inactive', async () => {
    await seed(playlistFixture(2, [1, 2]))
    const { result } = renderSelection(false)

    act(() => {
      fireEvent.keyDown(window, { key: 'a', ctrlKey: true })
    })
    expect(result.current.selectedFileCount).toBe(0)
  })
})
