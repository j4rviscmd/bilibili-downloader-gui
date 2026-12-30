import { store } from '@/app/store'
import { playlistApi } from '@/features/playlist/api/playlistApi'
import {
  clearSelection,
  resetPlaylistUi,
  setBatch,
  setSpaceMore,
  setVideoPages,
} from '@/features/playlist/model/playlistSlice'
import type { Playlist } from '@/features/playlist/types'
import { videoApi } from '@/features/video/api/videoApi'
import type { Video } from '@/features/video/types'
import { toast } from '@/shared/ui/toast'
import { mockInvoke, renderWithProviders, resetQueue } from '@/test/test-utils'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useNavigate } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import PlaylistContent from './index'

vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

// happy-dom cannot give Virtuoso a viewport: render every item and the
// Header component directly (same stub as FavoriteList.test).
vi.mock('react-virtuoso', () => ({
  Virtuoso: ({
    data,
    itemContent,
    components,
    context,
    endReached,
  }: {
    data: unknown[]
    itemContent: (index: number, item: unknown) => React.ReactNode
    components?: {
      Header?: (props: { context?: unknown }) => React.ReactNode
      Footer?: (props: { context?: unknown }) => React.ReactNode
    }
    context?: unknown
    endReached?: () => void
  }) => {
    const Header = components?.Header
    const Footer = components?.Footer
    return (
      <div>
        {Header ? <Header context={context} /> : null}
        {data.map((item, i) => (
          <div key={i}>{itemContent(i, item)}</div>
        ))}
        {Footer ? <Footer context={context} /> : null}
        {endReached ? (
          <button
            type="button"
            data-testid="virtuoso-end-reached"
            onClick={() => endReached()}
          />
        ) : null}
      </div>
    )
  },
}))

const toastSuccess = toast.success as unknown as ReturnType<typeof vi.fn>

const PLAYLIST_URL = 'https://space.bilibili.com/37737161/lists?sid=587216'
const routeFor = (url: string) => `/playlist?url=${encodeURIComponent(url)}`

function playlistFixture(
  videos: { bvid: string; parts: number | null }[],
  overrides: { id?: number; title?: string } = {},
) {
  const playlist: Playlist = {
    kind: 'season',
    id: overrides.id ?? 587216,
    title: overrides.title ?? '合集·拾枝杂谈',
    cover: null,
    description: null,
    owner: null,
    pubdate: 1700000000,
    total: videos.length,
    nextPage: null,
    videos: videos.map((v, i) => ({
      bvid: v.bvid,
      aid: i + 1,
      title: `video ${v.bvid}`,
      cover: 'c',
      duration: 60,
      pubdate: 1700000000,
      viewCount: 1,
      partCount: v.parts,
      parts:
        v.parts === null
          ? null
          : Array.from({ length: v.parts }, (_, k) => ({
              cid: (i + 1) * 1000 + k,
              page: k + 1,
              title: `P${k + 1}`,
              duration: 60,
            })),
    })),
  }
  return playlist
}

function videoInfo(parts: number): Video {
  return {
    title: 'v',
    bvid: 'BVx',
    isLimitedQuality: false,
    contentType: 'video',
    parts: Array.from({ length: parts }, (_, k) => ({
      part: `Part ${k + 1}`,
      defaultTitle: `v - Part ${k + 1}`,
      page: k + 1,
      cid: 100 + k,
      duration: 60,
      videoQualities: [],
      audioQualities: [],
      thumbnail: { url: 'u' },
      subtitles: [],
    })),
  }
}

const parts = () => store.getState().queue.filter((i) => i.kind === 'part')
const parents = () => store.getState().queue.filter((i) => i.kind === 'parent')

function GoTo({ label, target }: { label: string; target: string }) {
  const navigate = useNavigate()
  return <button onClick={() => navigate(target)}>{label}</button>
}

async function renderWithSecondPlaylist() {
  const playlistB = playlistFixture([{ bvid: 'BVB', parts: 1 }], {
    id: 2,
    title: '合集·B',
  })
  mockInvoke.mockImplementation(
    (_command: string, args?: { playlist?: { id: number } }) =>
      Promise.resolve(
        args?.playlist?.id === 2
          ? playlistB
          : playlistFixture([{ bvid: 'BVA', parts: 1 }]),
      ),
  )
  const { user } = renderWithProviders(
    <>
      <PlaylistContent />
      <GoTo
        label="go-b"
        target={routeFor(
          'https://space.bilibili.com/37737161/channel/collectiondetail?sid=2',
        )}
      />
    </>,
    { route: routeFor(PLAYLIST_URL) },
  )
  await screen.findAllByTestId('playlist-video')
  return user
}

describe('PlaylistContent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetQueue()
    store.dispatch(playlistApi.util.resetApiState())
    store.dispatch(videoApi.util.resetApiState())
    store.dispatch(resetPlaylistUi({ outputSubdir: null }))
  })

  it('renders the empty state without a url', () => {
    renderWithProviders(<PlaylistContent />, { route: '/playlist' })

    expect(screen.getByText('playlist.paste_hint')).toBeInTheDocument()
    expect(screen.queryByTestId('playlist-hero')).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('playlist-download-dock'),
    ).not.toBeInTheDocument()
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('loads the playlist from the url param and renders rows', async () => {
    mockInvoke.mockResolvedValue(
      playlistFixture([
        { bvid: 'BV1', parts: 1 },
        { bvid: 'BV2', parts: 1 },
      ]),
    )
    renderWithProviders(<PlaylistContent />, { route: routeFor(PLAYLIST_URL) })

    expect(await screen.findAllByTestId('playlist-video')).toHaveLength(2)
    expect(screen.getByTestId('playlist-hero')).toBeInTheDocument()
    expect(mockInvoke).toHaveBeenCalledWith('fetch_playlist', {
      playlist: { kind: 'auto', id: 587216, mid: 37737161 },
    })
  })

  it('shows the batch settings card above the list and the dock under it', async () => {
    mockInvoke.mockResolvedValue(playlistFixture([{ bvid: 'BV1', parts: 1 }]))
    renderWithProviders(<PlaylistContent />, { route: routeFor(PLAYLIST_URL) })
    await screen.findAllByTestId('playlist-video')

    const card = screen.getByTestId('playlist-batch-settings')
    expect(card).toHaveTextContent('search.batch_title')
    expect(card).toHaveTextContent('playlist.batch_applies')
    expect(
      screen.getByRole('button', { name: 'video.deselect_all' }),
    ).toBeInTheDocument()
    expect(screen.getByTestId('batch-queue-bar')).toBeInTheDocument()
    expect(
      screen.queryByText('video.no_parts_selected'),
    ).not.toBeInTheDocument()

    const order = Array.from(document.querySelectorAll('*'))
    const index = (el: HTMLElement) => order.indexOf(el)
    expect(index(screen.getByTestId('playlist-hero'))).toBeLessThan(index(card))
    expect(index(card)).toBeLessThan(index(screen.getByText('playlist.videos')))
    expect(index(screen.getByText('playlist.videos'))).toBeLessThan(
      index(screen.getAllByTestId('playlist-video')[0]),
    )
    expect(index(screen.getAllByTestId('playlist-video')[0])).toBeLessThan(
      index(screen.getByTestId('playlist-download-dock')),
    )
  })

  it('selects every file by default and toggles everything from the header button', async () => {
    mockInvoke.mockResolvedValue(
      playlistFixture([
        { bvid: 'BV1', parts: 12 },
        { bvid: 'BV2', parts: 1 },
      ]),
    )
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    await screen.findAllByTestId('playlist-video')
    await waitFor(() =>
      expect(store.getState().playlist.selection).toEqual({
        BV1: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        BV2: [1],
      }),
    )
    expect(screen.getByTestId('batch-queue-bar')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'video.deselect_all' }),
    ).toBeInTheDocument()

    await user.click(screen.getByTestId('batch-select-all'))
    await waitFor(() =>
      expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument(),
    )
    expect(store.getState().playlist.selection).toEqual({})
    expect(screen.getByText('video.no_parts_selected')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'video.select_all' }),
    ).toBeInTheDocument()
  })

  it('keeps the batch card mounted and applies a picked target to the selection', async () => {
    mockInvoke.mockResolvedValue(playlistFixture([{ bvid: 'BV1', parts: 1 }]))
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    await screen.findAllByTestId('playlist-video')
    const card = screen.getByTestId('playlist-batch-settings')

    await user.click(within(card).getByTestId('batch-quality-trigger'))
    await user.click(within(await screen.findByRole('menu')).getByText('720p'))
    await user.click(
      within(screen.getByTestId('playlist-video')).getByTestId('batch-select'),
    )
    await waitFor(() =>
      expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument(),
    )
    await user.click(
      within(screen.getByTestId('playlist-video')).getByTestId('batch-select'),
    )
    await screen.findByTestId('batch-queue-bar')
    expect(screen.getByTestId('playlist-batch-settings')).toBe(card)
    expect(within(card).getByTestId('batch-quality-trigger')).toHaveTextContent(
      '720p',
    )

    await user.click(screen.getByTestId('batch-queue-add'))

    await waitFor(() => expect(parents()).toHaveLength(1))
    expect(parts()[0].target?.settings).toMatchObject({ videoQuality: '64' })
    expect(screen.getByTestId('playlist-batch-settings')).toBe(card)
  })

  it('shows the load error when the fetch fails', async () => {
    mockInvoke.mockRejectedValue('ERR::PLAYLIST_NOT_FOUND')
    renderWithProviders(<PlaylistContent />, { route: routeFor(PLAYLIST_URL) })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'video.playlist_not_found',
    )
  })

  it('shows the raw error when it is not a mapped backend code', async () => {
    mockInvoke.mockRejectedValue('network down')
    renderWithProviders(<PlaylistContent />, { route: routeFor(PLAYLIST_URL) })

    expect(await screen.findByRole('alert')).toHaveTextContent('network down')
  })

  it('drops a video from the default selection, adds the rest and clears it', async () => {
    mockInvoke.mockResolvedValue(
      playlistFixture([
        { bvid: 'BV1', parts: 1 },
        { bvid: 'BV2', parts: 1 },
      ]),
    )
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    const rows = await screen.findAllByTestId('playlist-video')
    expect(await screen.findByTestId('batch-queue-bar')).toHaveTextContent(
      'playlist.selected_files',
    )

    await user.click(within(rows[1]).getByTestId('batch-select'))
    await user.click(screen.getByTestId('batch-queue-add'))

    await waitFor(() => expect(parents()).toHaveLength(1))
    expect(parts()[0].target).toMatchObject({ videoId: 'BV1', page: 1 })
    expect(parts()[0].target?.settings).toMatchObject({
      videoQuality: null,
      outputDir: null,
      outputSubdir: '合集·拾枝杂谈',
    })
    expect(toastSuccess).toHaveBeenCalledWith('playlist.added')
    await waitFor(() =>
      expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument(),
    )
  })

  it('asks before a large batch and enqueues the current selection', async () => {
    mockInvoke.mockResolvedValue(playlistFixture([{ bvid: 'BV1', parts: 60 }]))
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    const rows = await screen.findAllByTestId('playlist-video')

    await user.click(within(rows[0]).getByTestId('playlist-toggle-parts'))
    await user.click(screen.getByTestId('batch-queue-add'))
    await screen.findByTestId('batch-queue-confirm')

    expect(screen.getByTestId('batch-queue-confirm')).toHaveTextContent(
      'playlist.confirm_title',
    )
    fireEvent.click(screen.getAllByTestId('playlist-part')[0])
    await user.click(screen.getByTestId('batch-queue-confirm-add'))

    await waitFor(() => expect(parts()).toHaveLength(59))
    expect(parts().map((p) => p.partIndex)).not.toContain(1)
  })

  it('marks the confirmation as a lower bound when whole videos are selected', async () => {
    mockInvoke.mockImplementation((command: string) =>
      command === 'fetch_playlist'
        ? Promise.resolve(
            playlistFixture(
              Array.from({ length: 60 }, (_, i) => ({
                bvid: `BV${i + 1}`,
                parts: null,
              })),
            ),
          )
        : new Promise<Video>(() => {}),
    )
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    await screen.findAllByTestId('playlist-video')

    expect(screen.getByTestId('batch-queue-bar')).toHaveTextContent(
      'playlist.selected_files_at_least',
    )
    await user.click(screen.getByTestId('batch-queue-add'))

    expect(await screen.findByTestId('batch-queue-confirm')).toHaveTextContent(
      'playlist.confirm_title_at_least',
    )
    expect(mockInvoke.mock.calls.map((call) => call[0])).toEqual([
      'fetch_playlist',
    ])
  })

  it('selects whole videos by default without fetching their parts', async () => {
    mockInvoke.mockImplementation((command: string) =>
      command === 'fetch_playlist'
        ? Promise.resolve(
            playlistFixture([
              { bvid: 'BVA', parts: 1 },
              { bvid: 'BVB', parts: null },
            ]),
          )
        : new Promise<Video>(() => {}),
    )
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    await screen.findAllByTestId('playlist-video')
    await waitFor(() =>
      expect(store.getState().playlist.selection).toEqual({
        BVA: [1],
        BVB: 'all',
      }),
    )
    expect(mockInvoke.mock.calls.map((call) => call[0])).toEqual([
      'fetch_playlist',
    ])
    const unknownRow = within(screen.getAllByTestId('playlist-video')[1])
    expect(unknownRow.getByTestId('batch-select')).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(unknownRow.getByTestId('playlist-fetch-parts')).toBeInTheDocument()
    expect(screen.getByTestId('batch-queue-bar')).toHaveTextContent(
      'playlist.selected_files_at_least',
    )
    expect(screen.getByTestId('batch-queue-add')).toBeEnabled()

    await user.click(screen.getByTestId('batch-queue-add'))

    await waitFor(() => expect(parents()).toHaveLength(2))
    expect(parts()[0].target).toMatchObject({ videoId: 'BVA', page: 1 })
    expect(parts()[1].target).toMatchObject({ videoId: 'BVB', page: null })
    expect(toastSuccess).toHaveBeenCalledWith('playlist.added_at_least')
  })

  it("loads an uploader's uploads and defaults the subfolder to the uploader name", async () => {
    mockInvoke.mockResolvedValue({
      ...playlistFixture([{ bvid: 'BV1', parts: null }]),
      kind: 'space',
      id: 42,
      title: 'uploader',
      owner: { mid: 42, name: 'uploader', face: 'f' },
      pubdate: null,
    })
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor('https://space.bilibili.com/42'),
    })
    const rows = await screen.findAllByTestId('playlist-video')
    expect(mockInvoke).toHaveBeenCalledWith('fetch_playlist', {
      playlist: { kind: 'space', id: 42, mid: 42 },
    })
    expect(screen.getByText('playlist.kind_space')).toBeInTheDocument()
    expect(screen.getAllByText('playlist.video_count')).toHaveLength(2)
    expect(
      screen.getByText('playlist.output_subfolder_space'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('playlist-subfolder-toggle')).toHaveAttribute(
      'data-state',
      'checked',
    )
    expect(within(rows[0]).getByTestId('batch-select')).toHaveAttribute(
      'aria-checked',
      'true',
    )

    await user.click(screen.getByTestId('batch-queue-add'))

    await waitFor(() => expect(parents()).toHaveLength(1))
    expect(parts()[0].target).toMatchObject({ videoId: 'BV1', page: null })
    expect(parts()[0].target?.settings).toMatchObject({
      outputSubdir: 'uploader',
    })
  })

  it('loads the next uploader page on end reached and selects the new videos', async () => {
    const space = {
      ...playlistFixture([{ bvid: 'BV1', parts: null }]),
      kind: 'space',
      id: 42,
      title: 'uploader',
      owner: { mid: 42, name: 'uploader', face: 'f' },
      total: 3,
      nextPage: 2,
    }
    const page2 = {
      total: 3,
      nextPage: null,
      videos: playlistFixture([
        { bvid: 'BV1', parts: null },
        { bvid: 'BV2', parts: null },
      ]).videos,
    }
    mockInvoke.mockImplementation((command: string) =>
      command === 'fetch_space_page'
        ? Promise.resolve(page2)
        : Promise.resolve(space),
    )
    renderWithProviders(<PlaylistContent />, {
      route: routeFor('https://space.bilibili.com/42'),
    })
    await screen.findAllByTestId('playlist-video')
    expect(screen.getByText('playlist.video_count_loaded')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('virtuoso-end-reached'))

    await waitFor(() =>
      expect(screen.getAllByTestId('playlist-video')).toHaveLength(2),
    )
    expect(mockInvoke).toHaveBeenCalledWith('fetch_space_page', {
      mid: 42,
      pn: 2,
    })
    expect(
      screen.queryByText('playlist.video_count_loaded'),
    ).not.toBeInTheDocument()
    expect(screen.getAllByText('playlist.video_count')).toHaveLength(2)
    expect(
      within(screen.getAllByTestId('playlist-video')[1]).getByTestId(
        'batch-select',
      ),
    ).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('batch-queue-bar')).toHaveTextContent(
      'playlist.selected_files_at_least',
    )

    fireEvent.click(screen.getByTestId('virtuoso-end-reached'))
    expect(
      mockInvoke.mock.calls.filter((call) => call[0] === 'fetch_space_page'),
    ).toHaveLength(1)
  })

  it('remembers an end reached while the next page is still loading', async () => {
    const space = {
      ...playlistFixture([{ bvid: 'BV1', parts: null }]),
      kind: 'space',
      id: 42,
      title: 'uploader',
      owner: { mid: 42, name: 'uploader', face: 'f' },
      total: 2,
      nextPage: 2,
    }
    const page2 = {
      total: 2,
      nextPage: null,
      videos: playlistFixture([{ bvid: 'BV2', parts: null }]).videos,
    }
    mockInvoke.mockImplementation((command: string) =>
      command === 'fetch_space_page'
        ? Promise.resolve(page2)
        : Promise.resolve(space),
    )
    renderWithProviders(<PlaylistContent />, {
      route: routeFor('https://space.bilibili.com/42'),
    })
    await screen.findAllByTestId('playlist-video')

    act(() => {
      store.dispatch(setSpaceMore('loading'))
    })
    fireEvent.click(screen.getByTestId('virtuoso-end-reached'))
    expect(
      mockInvoke.mock.calls.filter((call) => call[0] === 'fetch_space_page'),
    ).toHaveLength(0)

    act(() => {
      store.dispatch(setSpaceMore('idle'))
    })
    await waitFor(() =>
      expect(screen.getAllByTestId('playlist-video')).toHaveLength(2),
    )
    expect(mockInvoke).toHaveBeenCalledWith('fetch_space_page', {
      mid: 42,
      pn: 2,
    })
  })

  it('keeps the loaded list when the next page fails and retries on demand', async () => {
    const space = {
      ...playlistFixture([{ bvid: 'BV1', parts: null }]),
      kind: 'space',
      id: 42,
      title: 'uploader',
      owner: { mid: 42, name: 'uploader', face: 'f' },
      total: 2,
      nextPage: 2,
    }
    let failNext = true
    mockInvoke.mockImplementation((command: string) => {
      if (command === 'fetch_space_page') {
        return failNext
          ? Promise.reject(new Error('ERR::RATE_LIMITED'))
          : Promise.resolve({
              total: 2,
              nextPage: null,
              videos: playlistFixture([{ bvid: 'BV2', parts: null }]).videos,
            })
      }
      return Promise.resolve(space)
    })
    renderWithProviders(<PlaylistContent />, {
      route: routeFor('https://space.bilibili.com/42'),
    })
    await screen.findAllByTestId('playlist-video')

    fireEvent.click(screen.getByTestId('virtuoso-end-reached'))
    expect(
      await screen.findByText('playlist.load_more_failed'),
    ).toBeInTheDocument()
    expect(screen.getAllByTestId('playlist-video')).toHaveLength(1)

    fireEvent.click(screen.getByTestId('virtuoso-end-reached'))
    expect(
      mockInvoke.mock.calls.filter((call) => call[0] === 'fetch_space_page'),
    ).toHaveLength(1)

    failNext = false
    fireEvent.click(screen.getByRole('button', { name: 'playlist.retry' }))
    await waitFor(() =>
      expect(screen.getAllByTestId('playlist-video')).toHaveLength(2),
    )
    expect(
      screen.queryByText('playlist.load_more_failed'),
    ).not.toBeInTheDocument()
  })

  it('fetches the parts on demand and turns the whole-video selection into pages', async () => {
    mockInvoke.mockImplementation((command: string) =>
      command === 'fetch_playlist'
        ? Promise.resolve(playlistFixture([{ bvid: 'BV1', parts: null }]))
        : Promise.resolve(videoInfo(2)),
    )
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    const rows = await screen.findAllByTestId('playlist-video')
    await waitFor(() =>
      expect(store.getState().playlist.selection).toEqual({ BV1: 'all' }),
    )
    expect(mockInvoke).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('playlist-part')).not.toBeInTheDocument()

    await user.click(within(rows[0]).getByTestId('playlist-fetch-parts'))

    expect(await screen.findAllByTestId('playlist-part')).toHaveLength(2)
    expect(store.getState().playlist.selection).toEqual({ BV1: [1, 2] })
    expect(screen.getByTestId('batch-queue-bar')).not.toHaveTextContent(
      'playlist.selected_files_at_least',
    )
  })

  it('keeps the row collapsed and marks parts failed when the lazy fetch fails', async () => {
    mockInvoke.mockImplementation((command: string) =>
      command === 'fetch_playlist'
        ? Promise.resolve(playlistFixture([{ bvid: 'BV1', parts: null }]))
        : Promise.reject('ERR::VIDEO_NOT_FOUND'),
    )
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    const rows = await screen.findAllByTestId('playlist-video')

    await user.click(within(rows[0]).getByTestId('playlist-fetch-parts'))

    await waitFor(() =>
      expect(screen.getByTestId('playlist-fetch-parts')).toHaveTextContent(
        'playlist.parts_failed',
      ),
    )
    expect(screen.queryByTestId('playlist-part')).not.toBeInTheDocument()
  })

  it('reports skipped parts when adding an already queued selection', async () => {
    mockInvoke.mockResolvedValue(playlistFixture([{ bvid: 'BV1', parts: 1 }]))
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    const rows = await screen.findAllByTestId('playlist-video')
    await screen.findByTestId('batch-queue-bar')

    await user.click(screen.getByTestId('batch-queue-add'))
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('playlist.added'),
    )
    await waitFor(() =>
      expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument(),
    )

    toastSuccess.mockClear()
    await user.click(within(rows[0]).getByTestId('batch-select'))
    await user.click(screen.getByTestId('batch-queue-add'))
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('playlist.added_with_skipped'),
    )
  })

  it('scrolls back to the top when another playlist opens', async () => {
    const user = await renderWithSecondPlaylist()
    const scroller = document.querySelector<HTMLElement>(
      '[data-testid="playlist-view"] > .overflow-y-auto',
    )
    if (!(scroller instanceof HTMLElement)) throw new Error('no scroller')
    scroller.scrollTop = 480

    await user.click(screen.getByText('go-b'))

    await screen.findByText('video BVB')
    expect(scroller.scrollTop).toBe(0)
  })

  it('resets the selection and batch settings when another playlist loads', async () => {
    const user = await renderWithSecondPlaylist()
    await screen.findByTestId('batch-queue-bar')
    act(() => {
      store.dispatch(setBatch({ videoQuality: '16' }))
    })

    await user.click(screen.getByText('go-b'))

    await screen.findByText('video BVB')
    expect(screen.getByTestId('batch-queue-bar')).toBeInTheDocument()
    expect(store.getState().playlist.selection).toEqual({ BVB: [1] })
    expect(store.getState().playlist.batch).toMatchObject({
      videoQuality: null,
      outputSubdir: '合集·B',
    })

    await user.click(screen.getByTestId('batch-queue-add'))
    await waitFor(() => expect(parents()).toHaveLength(1))
    expect(parts()[0].target?.settings).toMatchObject({
      videoQuality: null,
      outputSubdir: '合集·B',
    })
  })

  it('does not reapply the default selection on a same-key reload', async () => {
    let calls = 0
    let finishReload: (playlist: Playlist) => void = () => {}
    mockInvoke.mockImplementation((command: string) => {
      if (command !== 'fetch_playlist') {
        return Promise.resolve(videoInfo(1))
      }
      calls += 1
      return calls === 1
        ? Promise.resolve(playlistFixture([{ bvid: 'BV1', parts: 12 }]))
        : new Promise<Playlist>((resolve) => {
            finishReload = resolve
          })
    })
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    await screen.findAllByTestId('playlist-video')
    await waitFor(() =>
      expect(store.getState().playlist.selection).toEqual({
        BV1: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      }),
    )
    act(() => {
      store.dispatch(clearSelection())
      store.dispatch(setBatch({ videoQuality: '16' }))
    })

    await user.click(screen.getByTestId('playlist-url-submit'))
    await waitFor(() => expect(calls).toBe(2))
    await act(async () => {
      finishReload(playlistFixture([{ bvid: 'BV2', parts: 12 }]))
    })
    await screen.findByText('video BV2')

    expect(store.getState().playlist.selection).toEqual({})
    expect(store.getState().playlist.batch.videoQuality).toBe('16')
    expect(screen.getByText('video.no_parts_selected')).toBeInTheDocument()
  })

  it('prunes selections for videos removed by a same-key refresh', async () => {
    let calls = 0
    let finishReload: (playlist: Playlist) => void = () => {}
    mockInvoke.mockImplementation((command: string) => {
      if (command !== 'fetch_playlist') {
        return Promise.resolve(videoInfo(1))
      }
      calls += 1
      return calls === 1
        ? Promise.resolve(
            playlistFixture([
              { bvid: 'BV1', parts: 12 },
              { bvid: 'BV2', parts: 12 },
            ]),
          )
        : new Promise<Playlist>((resolve) => {
            finishReload = resolve
          })
    })
    const { user } = renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    await screen.findAllByTestId('playlist-video')
    await waitFor(() =>
      expect(store.getState().playlist.selection).toEqual({
        BV1: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        BV2: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      }),
    )
    act(() => {
      store.dispatch(setVideoPages({ bvid: 'BV1', pages: [1, 2] }))
    })

    await user.click(screen.getByTestId('playlist-url-submit'))
    await waitFor(() => expect(calls).toBe(2))
    await act(async () => {
      finishReload(
        playlistFixture([
          { bvid: 'BV1', parts: 12 },
          { bvid: 'BV3', parts: 12 },
        ]),
      )
    })
    await screen.findByText('video BV3')

    expect(store.getState().playlist.selection).toEqual({ BV1: [1, 2] })
  })

  it('retries a failed load when the same url is submitted again', async () => {
    let calls = 0
    let finishRetry: (playlist: Playlist) => void = () => {}
    mockInvoke.mockImplementation(() => {
      calls += 1
      return calls === 1
        ? Promise.reject('ERR::RATE_LIMITED')
        : new Promise<Playlist>((resolve) => {
            finishRetry = resolve
          })
    })
    renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    await screen.findByRole('alert')
    expect(calls).toBe(1)

    fireEvent.click(screen.getByTestId('playlist-url-submit'))

    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    )
    expect(document.querySelector('[data-slot="skeleton"]')).not.toBeNull()
    expect(calls).toBe(2)

    act(() => {
      finishRetry(playlistFixture([{ bvid: 'BV1', parts: 1 }]))
    })

    expect(await screen.findAllByTestId('playlist-video')).toHaveLength(1)
  })

  it('retries a failed load when an equivalent link form is submitted', async () => {
    let calls = 0
    mockInvoke.mockImplementation(() => {
      calls += 1
      return calls === 1
        ? Promise.reject('ERR::RATE_LIMITED')
        : Promise.resolve(playlistFixture([{ bvid: 'BV1', parts: 1 }]))
    })
    renderWithProviders(<PlaylistContent />, {
      route: routeFor(PLAYLIST_URL),
    })
    await screen.findByRole('alert')
    expect(calls).toBe(1)

    fireEvent.change(screen.getByPlaceholderText('playlist.paste_hint'), {
      target: {
        value: 'https://space.bilibili.com/37737161/lists/587216?spm=1',
      },
    })
    fireEvent.click(screen.getByTestId('playlist-url-submit'))

    expect(await screen.findAllByTestId('playlist-video')).toHaveLength(1)
    expect(calls).toBe(2)
  })

  it('keeps the selection when another playlist fails to load', async () => {
    const missingUrl =
      'https://space.bilibili.com/9617619/channel/collectiondetail?sid=999999999'
    mockInvoke.mockImplementation(
      (command: string, args?: { playlist?: { id: number } }) =>
        command === 'fetch_playlist' && args?.playlist?.id === 999999999
          ? Promise.reject('ERR::PLAYLIST_NOT_FOUND')
          : Promise.resolve(
              playlistFixture([
                { bvid: 'BV1', parts: 1 },
                { bvid: 'BV2', parts: 1 },
              ]),
            ),
    )
    const route = routeFor(PLAYLIST_URL)
    const { user } = renderWithProviders(
      <>
        <PlaylistContent />
        <GoTo label="go-missing" target={routeFor(missingUrl)} />
        <GoTo label="go-back" target={route} />
      </>,
      { route },
    )
    const rows = await screen.findAllByTestId('playlist-video')
    await screen.findByTestId('batch-queue-bar')
    await user.click(within(rows[1]).getByTestId('batch-select'))
    await waitFor(() =>
      expect(store.getState().playlist.selection).toEqual({ BV1: [1] }),
    )

    await user.click(screen.getByText('go-missing'))
    await screen.findByRole('alert')
    expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument()

    await user.click(screen.getByText('go-back'))

    await screen.findByTestId('batch-queue-bar')
    expect(store.getState().playlist.selection).toEqual({ BV1: [1] })
  })

  it('keeps the selection while another page is active', async () => {
    mockInvoke.mockResolvedValue(
      playlistFixture([
        { bvid: 'BV1', parts: 1 },
        { bvid: 'BV2', parts: 1 },
      ]),
    )
    const route = routeFor(PLAYLIST_URL)
    const { user } = renderWithProviders(
      <>
        <PlaylistContent />
        <GoTo label="go-downloads" target="/downloads" />
        <GoTo label="go-back" target={route} />
      </>,
      { route },
    )
    const rows = await screen.findAllByTestId('playlist-video')
    await screen.findByTestId('batch-queue-bar')
    await user.click(within(rows[1]).getByTestId('batch-select'))
    await waitFor(() =>
      expect(store.getState().playlist.selection).toEqual({ BV1: [1] }),
    )

    await user.click(screen.getByText('go-downloads'))
    await user.click(screen.getByText('go-back'))

    await screen.findByTestId('batch-queue-bar')
    expect(store.getState().playlist.selection).toEqual({ BV1: [1] })
  })
})
