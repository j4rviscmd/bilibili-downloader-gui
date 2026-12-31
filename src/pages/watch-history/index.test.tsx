import { store } from '@/app/store'
import { setUser } from '@/features/user/userSlice'
import type { PreviewTarget } from '@/features/video-search'
import type { WatchHistoryEntry } from '@/features/watch-history'
import WatchHistoryContent from '@/pages/watch-history'
import { renderWithProviders, resetQueue } from '@/test/test-utils'
import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Feature leaves and the data hook are covered by their own F3/F4 tests;
// here they are stubbed so this file locks the page's wiring only.
vi.mock('@/features/watch-history/hooks/useWatchHistory', () => ({
  useWatchHistory: vi.fn(),
}))
vi.mock('@/features/watch-history/ui/WatchHistoryList', () => ({
  WatchHistoryList: (props: {
    entries: unknown[]
    hasMore: boolean
    onDownload: (e: unknown) => void
    scrollParent: HTMLElement | null
    selected?: ReadonlySet<string>
    onToggle?: (e: WatchHistoryEntry) => void
    onPreview?: (target: PreviewTarget) => void
  }) => {
    // Record the element the page hands to the list so the ref handoff
    // (template scroller → Virtuoso customScrollParent) stays observable.
    lastScrollParent = props.scrollParent
    return (
      <div>
        <div data-testid="wh-list">
          count={props.entries.length} hasMore={String(props.hasMore)}
        </div>
        <button onClick={() => props.onDownload(mockEntry)}>download</button>
        <button
          data-testid="preview-row"
          onClick={() =>
            props.onPreview?.({
              bvid: 'BV1history',
              title: 'wh',
              page: 3,
              aid: 42,
            })
          }
        >
          preview
        </button>
        {props.entries.map((e) => {
          const entry = e as WatchHistoryEntry
          const key = `${entry.bvid}:${entry.cid}`
          return (
            <input
              key={key}
              type="checkbox"
              data-testid={`toggle-${key}`}
              checked={props.selected?.has(key) ?? false}
              onChange={() => props.onToggle?.(entry)}
            />
          )
        })}
      </div>
    )
  },
}))
vi.mock('@/features/watch-history/ui/WatchHistoryFilters', () => ({
  WatchHistoryFilters: (props: {
    value: string
    onChange: (v: string) => void
  }) => (
    <button onClick={() => props.onChange('week')}>
      wh-filters:{props.value}
    </button>
  ),
}))
vi.mock('@/features/watch-history/ui/WatchHistorySearch', () => ({
  WatchHistorySearch: (props: {
    value: string
    onChange: (v: string) => void
  }) => (
    <button onClick={() => props.onChange('query')}>
      wh-search:{props.value}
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
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

import { useWatchHistory } from '@/features/watch-history/hooks/useWatchHistory'
import { toast } from '@/shared/ui/toast'

/** A watch history entry passed through the mocked list's onDownload. */
const mockEntry: WatchHistoryEntry = {
  aid: 42,
  bvid: 'BV1history',
  cid: 42,
  page: 3,
  title: 'wh',
  cover: 'c.jpg',
  viewAt: 0,
  duration: 10,
  progress: 0,
  url: 'https://www.bilibili.com/video/BV1history?p=3',
}

const queueState = () => store.getState().queue

/** Last scrollParent the page handed to the (mocked) list. */
let lastScrollParent: HTMLElement | null = null

function createMockUseWatchHistory(
  overrides: Partial<ReturnType<typeof useWatchHistory>> = {},
): ReturnType<typeof useWatchHistory> {
  return {
    entries: [],
    cursor: null,
    loading: false,
    loadingMore: false,
    error: null,
    searchQuery: '',
    dateFilter: 'all',
    fetchInitial: vi.fn(),
    fetchMore: vi.fn(),
    refresh: vi.fn(),
    setSearch: vi.fn(),
    setDate: vi.fn(),
    ...overrides,
  } as ReturnType<typeof useWatchHistory>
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
        wbiImg: { imgUrl: '', subUrl: '' },
      },
      hasCookie: loggedIn,
    }),
  )
}

describe('WatchHistoryContent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetQueue()
    seedLoggedIn(true)
    vi.mocked(useWatchHistory).mockReturnValue(createMockUseWatchHistory())
  })

  it('renders the login-required notice and skips fetching when logged out', () => {
    seedLoggedIn(false)
    const fetchInitial = vi.fn()
    vi.mocked(useWatchHistory).mockReturnValue(
      createMockUseWatchHistory({ fetchInitial }),
    )

    renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    expect(screen.getByText('watchHistory.loginRequired')).toBeInTheDocument()
    expect(fetchInitial).not.toHaveBeenCalled()
  })

  it('fetches initial history on mount when logged in and sets the title', () => {
    const fetchInitial = vi.fn()
    vi.mocked(useWatchHistory).mockReturnValue(
      createMockUseWatchHistory({ fetchInitial }),
    )

    renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    expect(fetchInitial).toHaveBeenCalledTimes(1)
    expect(screen.getByText('watchHistory.title')).toBeInTheDocument()
    expect(document.title).toBe('watchHistory.title - app.title')
  })

  it('wires search and date filters to the hook setters', async () => {
    const setSearch = vi.fn()
    const setDate = vi.fn()
    vi.mocked(useWatchHistory).mockReturnValue(
      createMockUseWatchHistory({
        searchQuery: 'kw',
        dateFilter: 'month',
        setSearch,
        setDate,
      }),
    )

    const { user } = renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    expect(screen.getByText('wh-search:kw')).toBeInTheDocument()
    expect(screen.getByText('wh-filters:month')).toBeInTheDocument()
    await user.click(screen.getByText('wh-search:kw'))
    expect(setSearch).toHaveBeenCalledWith('query')
    await user.click(screen.getByText('wh-filters:month'))
    expect(setDate).toHaveBeenCalledWith('week')
  })

  it('wires list props from the hook (entries, hasMore)', () => {
    vi.mocked(useWatchHistory).mockReturnValue(
      createMockUseWatchHistory({
        entries: [mockEntry, mockEntry],
        cursor: { isEnd: false } as never,
      }),
    )

    renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    expect(screen.getByTestId('wh-list')).toHaveTextContent('count=2')
    expect(screen.getByTestId('wh-list')).toHaveTextContent('hasMore=true')
  })

  it('shows the error alert outside the list when the hook errored', () => {
    vi.mocked(useWatchHistory).mockReturnValue(
      createMockUseWatchHistory({ error: 'network down' }),
    )

    renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    expect(screen.getByText('network down')).toBeInTheDocument()
  })

  it('refresh button calls refresh and toasts success', async () => {
    const refresh = vi.fn()
    vi.mocked(useWatchHistory).mockReturnValue(
      createMockUseWatchHistory({ refresh }),
    )

    const { user } = renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    await user.click(screen.getByText('watchHistory.refresh'))
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith(
      'watchHistory.refreshed',
    )
  })

  it('opens and closes the preview dialog from a row preview target', async () => {
    const { user } = renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    await user.click(screen.getByTestId('preview-row'))

    expect(screen.getByTestId('preview-dialog')).toHaveTextContent(
      'BV1history|wh|p3|aid42',
    )
    await user.click(screen.getByText('close-preview'))
    expect(screen.queryByTestId('preview-dialog')).toBeNull()
  })

  it('onDownload stores a pending download and navigates home', async () => {
    const { user } = renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    await user.click(screen.getByText('download'))

    expect(store.getState().input.pendingDownload).toEqual({
      bvid: 'BV1history',
      cid: 42,
      page: 3,
    })
  })

  it('shows the batch bar while rows are selected', async () => {
    vi.mocked(useWatchHistory).mockReturnValue(
      createMockUseWatchHistory({
        entries: [mockEntry, { ...mockEntry, cid: 43 }],
      }),
    )
    const { user } = renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    await user.click(screen.getByTestId('toggle-BV1history:42'))

    expect(screen.getByTestId('batch-queue-bar')).toBeInTheDocument()
    expect(screen.queryByText('watchHistory.refresh')).not.toBeInTheDocument()
  })

  it('adds selected entries in list order with cid and clears the selection', async () => {
    const second: WatchHistoryEntry = {
      ...mockEntry,
      bvid: 'BV2history',
      cid: 43,
      page: 1,
      title: 'wh2',
      cover: 'd.jpg',
    }
    vi.mocked(useWatchHistory).mockReturnValue(
      createMockUseWatchHistory({ entries: [second, mockEntry] }),
    )
    const { user } = renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    await user.click(screen.getByTestId('toggle-BV2history:43'))
    await user.click(screen.getByTestId('toggle-BV1history:42'))
    await user.click(screen.getByTestId('batch-queue-add'))

    const queue = queueState()
    expect(queue.filter((i) => !i.parentId).map((i) => i.videoId)).toEqual([
      'BV2history',
      'BV1history',
    ])
    const parts = queue.filter((i) => i.parentId)
    expect(parts.map((i) => i.target)).toEqual([
      { videoId: 'BV2history', page: 1, cid: 43 },
      { videoId: 'BV1history', page: 3, cid: 42 },
    ])
    expect(parts.map((i) => i.title)).toEqual(['wh2', 'wh'])
    expect(parts.map((i) => i.thumbnailUrl)).toEqual(['d.jpg', 'c.jpg'])
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith('batchQueue.added')
    expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument()
    expect(screen.getByTestId('toggle-BV1history:42')).not.toBeChecked()
  })

  it('hosts the list in the page-level scroller and hands that scroller to it', () => {
    renderWithProviders(<WatchHistoryContent />, {
      route: '/watch-history',
    })

    // Whole-page scroll: the element passed as scrollParent is the
    // template's overflow-y-auto container and contains the list.
    expect(lastScrollParent).toBeInstanceOf(HTMLElement)
    expect(lastScrollParent!.className).toContain('overflow-y-auto')
    expect(lastScrollParent!.contains(screen.getByTestId('wh-list'))).toBe(true)
  })
})
