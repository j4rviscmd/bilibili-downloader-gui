import { store, useSelector } from '@/app/store'
import {
  reset,
  setFolders,
  setSelectedFolder,
  setVideos,
} from '@/features/favorite/model/favoriteSlice'
import {
  cacheFavoriteFolders,
  getFavoriteFoldersFromCache,
} from '@/features/favorite/model/favoriteStateCache'
import type { FavoriteFolder, FavoriteVideo } from '@/features/favorite/types'
import { setUser } from '@/features/user/userSlice'
import type { PreviewTarget } from '@/features/video-search'
import FavoriteContent from '@/pages/favorite'
import { mockInvoke, renderWithProviders, resetQueue } from '@/test/test-utils'
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Feature leaves and the data hook are covered by their own tests; here
// they are stubbed so this file locks the page's wiring only.
vi.mock('@/features/favorite/hooks/useFavorite', () => ({
  useFavorite: vi.fn(),
  formatDuration: vi.fn(),
  formatPlayCount: vi.fn(),
}))
vi.mock('@/features/favorite/ui/FavoriteList', () => ({
  default: (props: {
    videos: unknown[]
    hasMore: boolean
    onDownload: (v: unknown) => void
    scrollParent: HTMLElement | null
    selected?: ReadonlySet<number>
    onToggle?: (v: FavoriteVideo) => void
    onRemove?: (v: FavoriteVideo) => void
    onPreview?: (target: PreviewTarget) => void
  }) => {
    // Record the element the page hands to the list so the ref handoff
    // (template scroller → Virtuoso customScrollParent) stays observable.
    lastScrollParent = props.scrollParent
    return (
      <div>
        <div data-testid="fav-list">
          count={props.videos.length} hasMore={String(props.hasMore)}
        </div>
        <button onClick={() => props.onDownload(mockVideo)}>download</button>
        <button
          data-testid="preview-row"
          onClick={() =>
            props.onPreview?.({
              bvid: 'BV1fav',
              title: 'fav',
              aid: 1,
            })
          }
        >
          preview
        </button>
        {props.videos.map((v) => {
          const video = v as FavoriteVideo
          return (
            <span key={video.id}>
              {video.attr === 0 && (
                <input
                  type="checkbox"
                  data-testid={`toggle-${video.id}`}
                  checked={props.selected?.has(video.id) ?? false}
                  onChange={() => props.onToggle?.(video)}
                />
              )}
              {props.onRemove && (
                <button
                  data-testid={`remove-${video.id}`}
                  onClick={() => props.onRemove?.(video)}
                >
                  remove
                </button>
              )}
            </span>
          )
        })}
      </div>
    )
  },
}))
vi.mock('@/features/favorite/ui/FolderSelector', () => ({
  default: (props: {
    folders: unknown[]
    selectedId: number | null
    loading: boolean
    onSelect: (id: number) => void
  }) => (
    <button onClick={() => props.onSelect(7)}>
      folder-selector:{props.folders.length}:{props.selectedId}:
      {String(props.loading)}
    </button>
  ),
}))
vi.mock('@/features/video-search/ui/VideoPreviewDialog', () => ({
  VideoPreviewDialog: ({
    entry,
    onClose,
  }: {
    entry: PreviewTarget | null
    onClose: () => void
  }) =>
    entry ? (
      <div data-testid="preview-dialog">
        {entry.bvid}|{entry.title}|p{entry.page ?? 1}|aid{entry.aid ?? 0}
        <button onClick={onClose}>close-preview</button>
      </div>
    ) : null,
}))
vi.mock('@/shared/ui/toast', () => ({
  toast: {
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
    success: vi.fn(),
  },
}))

import { useFavorite } from '@/features/favorite/hooks/useFavorite'
import { toast } from '@/shared/ui/toast'

/** A favorite video passed through the mocked list's onDownload. */
const mockVideo: FavoriteVideo = {
  id: 1,
  bvid: 'BV1fav',
  page: 2,
  attr: 0,
  title: 'fav',
  cover: 'c.jpg',
  duration: 1,
  playCount: 0,
  collectCount: 0,
  link: '',
  upper: { mid: 1, name: 'u', face: '' },
}

function video(overrides: Partial<FavoriteVideo>): FavoriteVideo {
  return { ...mockVideo, ...overrides }
}

const queueState = () => store.getState().queue

/** Last scrollParent the page handed to the (mocked) list. */
let lastScrollParent: HTMLElement | null = null

const mockFolders = [{ id: 1, title: 'Default' }] as unknown as FavoriteFolder[]

function createMockUseFavorite(
  overrides: Partial<ReturnType<typeof useFavorite>> = {},
): ReturnType<typeof useFavorite> {
  return {
    folders: [],
    selectedFolderId: null,
    videos: [],
    hasMore: false,
    loading: false,
    foldersLoading: false,
    error: null,
    selectFolder: vi.fn(),
    loadMore: vi.fn(),
    refresh: vi.fn(),
    ...overrides,
  } as ReturnType<typeof useFavorite>
}

function seedLoggedIn(loggedIn: boolean) {
  store.dispatch(
    setUser({
      code: 0,
      message: '',
      ttl: 0,
      data: {
        uname: loggedIn ? 'tester' : '',
        isLogin: loggedIn,
        mid: loggedIn ? 42 : undefined,
        wbiImg: { imgUrl: '', subUrl: '' },
      },
      hasCookie: loggedIn,
    }),
  )
}

describe('FavoriteContent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetQueue()
    seedLoggedIn(true)
    vi.mocked(useFavorite).mockReturnValue(createMockUseFavorite())
  })

  it('renders the login-required notice when logged out', () => {
    seedLoggedIn(false)

    renderWithProviders(<FavoriteContent />, { route: '/favorite' })

    expect(screen.getByText('favorite.loginRequired')).toBeInTheDocument()
    expect(vi.mocked(useFavorite)).not.toHaveBeenCalledWith(expect.anything())
  })

  it('passes the logged-in mid to useFavorite and sets the title', () => {
    renderWithProviders(<FavoriteContent />, { route: '/favorite' })

    expect(vi.mocked(useFavorite)).toHaveBeenCalledWith(42)
    expect(screen.getByText('favorite.title')).toBeInTheDocument()
    expect(document.title).toBe('favorite.title - app.title')
  })

  it('wires folder selector props and forwards folder selection', async () => {
    vi.mocked(useFavorite).mockReturnValue(
      createMockUseFavorite({
        folders: mockFolders,
        selectedFolderId: 1,
      }),
    )

    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    expect(screen.getByText('folder-selector:1:1:false')).toBeInTheDocument()
    await user.click(screen.getByText(/folder-selector/))
    expect(
      vi.mocked(useFavorite).mock.results[0]!.value.selectFolder,
    ).toHaveBeenCalledWith(7)
  })

  it('wires list props from the hook', () => {
    vi.mocked(useFavorite).mockReturnValue(
      createMockUseFavorite({
        videos: [mockVideo, mockVideo, mockVideo],
        hasMore: true,
      }),
    )

    renderWithProviders(<FavoriteContent />, { route: '/favorite' })

    expect(screen.getByTestId('fav-list')).toHaveTextContent('count=3')
    expect(screen.getByTestId('fav-list')).toHaveTextContent('hasMore=true')
  })

  it('disables refresh while loading or without a selected folder', async () => {
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    const refreshButton = screen
      .getByText('favorite.refresh')
      .closest('button')!
    expect(refreshButton).toBeDisabled()

    // A selected folder unlocks the button.
    const refresh = vi.fn()
    vi.mocked(useFavorite).mockReturnValue(
      createMockUseFavorite({ selectedFolderId: 1, refresh }),
    )
    // Re-render is driven by the hook mock changing; re-mount the page.
    // (Simplest reliable way with a module-level vi.fn hook mock.)
    renderWithProviders(<FavoriteContent />, { route: '/favorite' })
    const enabledButton = screen
      .getAllByText('favorite.refresh')
      .pop()!
      .closest('button')!
    expect(enabledButton).toBeEnabled()
    await user.click(enabledButton)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith('favorite.refreshed')
  })

  it('opens and closes the preview dialog from a row preview target', async () => {
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    await user.click(screen.getByTestId('preview-row'))

    expect(screen.getByTestId('preview-dialog')).toHaveTextContent(
      'BV1fav|fav|p1|aid1',
    )
    await user.click(screen.getByText('close-preview'))
    expect(screen.queryByTestId('preview-dialog')).toBeNull()
  })

  it('onDownload stores a pending download with a null cid and targets the first part', async () => {
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    await user.click(screen.getByText('download'))

    expect(store.getState().input.pendingDownload).toEqual({
      bvid: 'BV1fav',
      cid: null,
      page: 1,
    })
  })

  it('shows the batch bar instead of folder and refresh while rows are selected', async () => {
    vi.mocked(useFavorite).mockReturnValue(
      createMockUseFavorite({
        folders: mockFolders,
        selectedFolderId: 1,
        videos: [video({ id: 1 }), video({ id: 2 })],
      }),
    )
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    await user.click(screen.getByTestId('toggle-1'))

    expect(screen.getByTestId('batch-queue-bar')).toBeInTheDocument()
    expect(screen.queryByText(/folder-selector/)).not.toBeInTheDocument()
    expect(screen.queryByText('favorite.refresh')).not.toBeInTheDocument()

    await user.click(screen.getByTestId('toggle-1'))

    expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument()
    expect(screen.getByText(/folder-selector/)).toBeInTheDocument()
    expect(screen.getByText('favorite.refresh')).toBeInTheDocument()
  })

  it('asks before adding 50 or more videos and keeps the selection when cancelled', async () => {
    vi.mocked(useFavorite).mockReturnValue(
      createMockUseFavorite({
        videos: Array.from({ length: 50 }, (_, i) =>
          video({ id: i + 1, bvid: `BV${i + 1}` }),
        ),
      }),
    )
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    await user.click(screen.getByTestId('toggle-1'))
    await user.click(screen.getByTestId('batch-select-all'))
    await user.click(screen.getByTestId('batch-queue-add'))

    expect(screen.getByTestId('batch-queue-confirm')).toBeInTheDocument()
    expect(queueState().filter((i) => !i.parentId)).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'actions.cancel' }))

    await waitFor(() =>
      expect(
        screen.queryByTestId('batch-queue-confirm'),
      ).not.toBeInTheDocument(),
    )
    expect(screen.getByTestId('batch-queue-bar')).toBeInTheDocument()

    await user.click(screen.getByTestId('batch-queue-add'))
    await user.click(
      screen.getByRole('button', { name: 'batchQueue.confirm_add' }),
    )

    await waitFor(() =>
      expect(queueState().filter((i) => !i.parentId)).toHaveLength(50),
    )
    expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument()
  })

  it('adds selected videos in list order as page 1 and clears the selection', async () => {
    vi.mocked(useFavorite).mockReturnValue(
      createMockUseFavorite({
        videos: [
          video({ id: 1, bvid: 'BVa' }),
          video({ id: 2, bvid: 'BVb' }),
          video({ id: 3, bvid: 'BVc' }),
        ],
      }),
    )
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    await user.click(screen.getByTestId('toggle-1'))
    await user.click(screen.getByTestId('toggle-3'))
    await user.click(screen.getByTestId('batch-queue-add'))

    const queue = queueState()
    expect(queue.filter((i) => !i.parentId).map((i) => i.videoId)).toEqual([
      'BVa',
      'BVc',
    ])
    const parts = queue.filter((i) => i.parentId)
    expect(parts.map((i) => i.target)).toEqual([
      { videoId: 'BVa', page: 1, cid: null },
      { videoId: 'BVc', page: 1, cid: null },
    ])
    expect(parts.map((i) => i.title)).toEqual(['fav', 'fav'])
    expect(parts.map((i) => i.thumbnailUrl)).toEqual(['c.jpg', 'c.jpg'])
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith('batchQueue.added')
    expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument()
    expect(screen.getByTestId('toggle-1')).not.toBeChecked()
    expect(screen.getByTestId('toggle-3')).not.toBeChecked()
  })

  it('excludes deleted videos from the selection', async () => {
    vi.mocked(useFavorite).mockReturnValue(
      createMockUseFavorite({
        videos: [
          video({ id: 1, bvid: 'BVa' }),
          video({ id: 2, bvid: 'BVgone', attr: 9 }),
          video({ id: 3, bvid: 'BVc' }),
        ],
      }),
    )
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    expect(screen.queryByTestId('toggle-2')).not.toBeInTheDocument()
    await user.click(screen.getByTestId('toggle-1'))
    await user.click(screen.getByTestId('batch-select-all'))
    await user.click(screen.getByTestId('batch-queue-add'))

    expect(
      queueState()
        .filter((i) => !i.parentId)
        .map((i) => i.videoId),
    ).toEqual(['BVa', 'BVc'])
  })

  it('hosts the list in the page-level scroller and hands that scroller to it', () => {
    renderWithProviders(<FavoriteContent />, { route: '/favorite' })

    // Whole-page scroll: the element passed as scrollParent is the
    // template's overflow-y-auto container and contains the list.
    expect(lastScrollParent).toBeInstanceOf(HTMLElement)
    expect(lastScrollParent!.className).toContain('overflow-y-auto')
    expect(lastScrollParent!.contains(screen.getByTestId('fav-list'))).toBe(
      true,
    )
  })
})

describe('FavoriteContent remove flow', () => {
  const loadMore = vi.fn()
  const refresh = vi.fn()

  function hookFromStore(): typeof useFavorite {
    return (() => {
      // Subscribe the page to the slice so the mocked hook tracks dispatches.
      useSelector((state) => state.favorite)
      return {
        ...store.getState().favorite,
        selectFolder: vi.fn(),
        loadMore,
        refresh,
      }
    }) as typeof useFavorite
  }

  function seedFolder(videos: FavoriteVideo[], hasMore = false) {
    store.dispatch(reset())
    store.dispatch(
      setFolders([
        { id: 1, title: 'Later', mediaCount: videos.length, isDefault: false },
        { id: 2, title: 'Other', mediaCount: 5, isDefault: false },
      ]),
    )
    store.dispatch(setSelectedFolder(1))
    store.dispatch(setVideos({ videos, hasMore, totalCount: videos.length }))
  }

  beforeEach(() => {
    vi.clearAllMocks()
    loadMore.mockReset()
    refresh.mockReset()
    seedLoggedIn(true)
    vi.mocked(useFavorite).mockImplementation(hookFromStore())
  })

  it('asks before removing a row and cancels without invoking', async () => {
    seedFolder([video({ id: 1 }), video({ id: 2 })])
    cacheFavoriteFolders(42, 1, [
      { id: 1, title: 'Later', mediaCount: 1, isDefault: false },
    ])
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    await user.click(screen.getByTestId('remove-1'))
    const dialog = screen.getByTestId('batch-queue-confirm')
    expect(dialog).toHaveTextContent('favorite.removeConfirmTitle')
    expect(dialog).toHaveTextContent('favorite.removeConfirmBody')
    expect(screen.getByTestId('batch-queue-confirm-action')).toHaveTextContent(
      'favorite.removeConfirmAction',
    )
    expect(mockInvoke).not.toHaveBeenCalledWith('remove_favorite_videos')

    await user.click(screen.getByTestId('batch-queue-confirm-cancel'))
    await waitFor(() =>
      expect(screen.queryByTestId('batch-queue-confirm')).toBeNull(),
    )
    expect(mockInvoke).not.toHaveBeenCalledWith('remove_favorite_videos')
    expect(screen.getByTestId('remove-1')).toBeInTheDocument()

    await user.click(screen.getByTestId('remove-1'))
    await user.click(
      screen.getByRole('button', {
        name: 'favorite.removeConfirmAction',
      }),
    )

    await waitFor(() => expect(screen.queryByTestId('remove-1')).toBeNull())
    expect(mockInvoke).toHaveBeenCalledWith('remove_favorite_videos', {
      mediaId: 1,
      resources: [1],
    })
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith('favorite.removed')
    expect(store.getState().favorite.folders[0]!.mediaCount).toBe(1)
    expect(getFavoriteFoldersFromCache(42, 1)).toEqual([
      { id: 1, title: 'Later', mediaCount: 1, isDefault: false, favState: 0 },
    ])
  })

  it('removes the selected rows in one request', async () => {
    seedFolder([video({ id: 1 }), video({ id: 2 }), video({ id: 3 })])
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    await user.click(screen.getByTestId('toggle-1'))
    await user.click(screen.getByTestId('toggle-3'))
    await user.click(screen.getByTestId('batch-remove-favorites'))
    await user.click(
      screen.getByRole('button', {
        name: 'favorite.removeConfirmAction',
      }),
    )

    await waitFor(() =>
      expect(mockInvoke).toHaveBeenCalledWith('remove_favorite_videos', {
        mediaId: 1,
        resources: [1, 3],
      }),
    )
    expect(screen.queryByTestId('batch-queue-bar')).toBeNull()
    expect(screen.getByTestId('toggle-2')).not.toBeChecked()
    expect(screen.getByTestId('remove-2')).toBeInTheDocument()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('reloads from the first page after a removal while more pages exist', async () => {
    seedFolder([video({ id: 1 }), video({ id: 2 })], true)
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    await user.click(screen.getByTestId('remove-1'))
    await user.click(
      screen.getByRole('button', {
        name: 'favorite.removeConfirmAction',
      }),
    )

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1))
    expect(loadMore).not.toHaveBeenCalled()
  })

  it('toasts the mapped error and keeps the rows when removal fails', async () => {
    mockInvoke.mockRejectedValue('ERR::FAV_VIDEO_GONE')
    seedFolder([video({ id: 1 })])
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    await user.click(screen.getByTestId('remove-1'))
    await user.click(
      screen.getByRole('button', {
        name: 'favorite.removeConfirmAction',
      }),
    )

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('favorite.videoGone'),
    )
    expect(screen.getByTestId('remove-1')).toBeInTheDocument()
  })

  it('keeps the rows and the selection when a batch removal fails', async () => {
    mockInvoke.mockRejectedValue('ERR::FAV_FAILED')
    seedFolder([video({ id: 1 }), video({ id: 2 }), video({ id: 3 })])
    const { user } = renderWithProviders(<FavoriteContent />, {
      route: '/favorite',
    })

    await user.click(screen.getByTestId('toggle-1'))
    await user.click(screen.getByTestId('toggle-3'))
    await user.click(screen.getByTestId('batch-remove-favorites'))
    await user.click(screen.getByTestId('batch-queue-confirm-action'))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('favorite.failed'),
    )
    expect(screen.queryByTestId('batch-queue-confirm')).toBeNull()
    expect(screen.getByTestId('toggle-1')).toBeChecked()
    expect(screen.getByTestId('toggle-3')).toBeChecked()
    expect(screen.getByTestId('remove-3')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })
})
