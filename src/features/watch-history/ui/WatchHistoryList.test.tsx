/**
 * WatchHistoryList suite.
 *
 * Loading/empty states render synchronously. happy-dom cannot give
 * react-virtuoso a viewport, so the populated path runs through a
 * Virtuoso stub that executes itemContent/endReached/components.Footer
 * directly (same technique as FavoriteList.test.tsx). Per-entry
 * behavior is covered by WatchHistoryItem.test.tsx.
 */

import { store } from '@/app/store'
import { renderWithProviders } from '@/test/test-utils'
import { screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { WatchHistoryEntry } from '../types'
import { WatchHistoryList } from './WatchHistoryList'

const SKELETON = '[data-slot="skeleton"]'

// Minimal Virtuoso stand-in: renders every item through itemContent,
// mounts the Footer component and fires endReached once (deferred so
// React has committed first).
vi.mock('react-virtuoso', () => ({
  Virtuoso: ({
    data,
    itemContent,
    endReached,
    components,
    customScrollParent,
    style,
  }: {
    data: unknown[]
    itemContent: (index: number, item: unknown) => React.ReactNode
    endReached?: () => void
    components?: { Footer?: () => React.ReactNode }
    customScrollParent?: HTMLElement | undefined
    style?: { height?: string } | undefined
  }) => {
    Promise.resolve().then(() => endReached?.())
    const Footer = components?.Footer
    return (
      <div
        data-virtuoso-scroller
        data-rides-scroll-parent={customScrollParent ? 'yes' : 'no'}
        data-own-height={style?.height ?? 'unset'}
      >
        {data.map((item, i) => (
          <div key={i}>{itemContent(i, item)}</div>
        ))}
        {Footer ? <Footer /> : null}
      </div>
    )
  },
}))

const entry: WatchHistoryEntry = {
  title: 'A watched video',
  cover: 'https://img.example/c.jpg',
  aid: 42,
  bvid: 'BV1zz',
  cid: 1,
  page: 1,
  viewAt: Math.floor(Date.now() / 1000),
  duration: 100,
  progress: 10,
  url: 'https://www.bilibili.com/video/BV1zz',
}

function renderList(
  overrides: Partial<Parameters<typeof WatchHistoryList>[0]> = {},
) {
  const onLoadMore = vi.fn()
  const onDownload = vi.fn()
  const utils = renderWithProviders(
    <WatchHistoryList
      entries={[entry]}
      loading={false}
      loadingMore={false}
      hasMore={false}
      onLoadMore={onLoadMore}
      onDownload={onDownload}
      scrollParent={null}
      {...overrides}
    />,
  )
  return { ...utils, onLoadMore, onDownload }
}

beforeAll(() => {
  // happy-dom ships no ResizeObserver; react-virtuoso requires one.
  if (!('ResizeObserver' in globalThis)) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
  }
})

describe('WatchHistoryList', () => {
  it('shows a skeleton while the initial fetch runs', () => {
    renderList({ loading: true })

    expect(document.querySelector('[data-virtuoso-scroller]')).toBeNull()
    expect(document.querySelector(SKELETON)).not.toBeNull()
    expect(document.querySelector('svg')).toBeNull()
    expect(screen.getByText('watchHistory.loading')).toBeInTheDocument()
  })

  it('shows the empty state when there are no entries', () => {
    renderList({ entries: [] })

    expect(screen.getByText('watchHistory.empty')).toBeInTheDocument()
    // Whole-page scroll: the empty state carries its own min-height floor
    // instead of relying on a flex-constrained list region.
    expect(document.querySelector('.min-h-\\[400px\\]')).not.toBeNull()
  })

  it('renders every entry and requests the next page at the end', async () => {
    const { onLoadMore } = renderList({ hasMore: true })

    // itemContent executed through the stub
    expect(screen.getByText('A watched video')).toBeInTheDocument()
    await vi.waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(1))
  })

  it('does not request more pages while a page is loading', async () => {
    const { onLoadMore } = renderList({ hasMore: true, loadingMore: true })

    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(onLoadMore).not.toHaveBeenCalled()
  })

  it('does not request more pages when hasMore is false', async () => {
    const { onLoadMore } = renderList({ hasMore: false })

    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(onLoadMore).not.toHaveBeenCalled()
  })

  it('shows the footer skeleton only while loading more', () => {
    const props = {
      entries: [entry],
      loading: false,
      loadingMore: true,
      hasMore: true,
      onLoadMore: vi.fn(),
      onDownload: vi.fn(),
      scrollParent: null,
    }
    const { rerender } = renderWithProviders(<WatchHistoryList {...props} />)

    // Footer renders the skeleton rows while loadingMore
    const scroller = document.querySelector('[data-virtuoso-scroller]')!
    expect(scroller.lastElementChild?.querySelector(SKELETON)).not.toBeNull()

    rerender(
      <Provider store={store}>
        <WatchHistoryList {...props} loadingMore={false} />
      </Provider>,
    )

    // Footer returns null otherwise: last child is the entry row itself
    expect(document.querySelector(SKELETON)).toBeNull()
    const settled = document.querySelector('[data-virtuoso-scroller]')!
    expect(settled.lastElementChild?.textContent).toContain('A watched video')
  })

  it('rides the page scroll container via customScrollParent when provided', () => {
    renderList({
      scrollParent: document.createElement('div'),
    })

    // The page-level container owns the scrolling: Virtuoso must not
    // bring its own scroller height in this mode.
    const scroller = document.querySelector('[data-virtuoso-scroller]')!
    expect(scroller).toHaveAttribute('data-rides-scroll-parent', 'yes')
    expect(scroller).toHaveAttribute('data-own-height', 'unset')
  })

  it('reports a preview target with the entry page and aid', async () => {
    const onPreview = vi.fn()
    const { user } = renderList({
      entries: [{ ...entry, page: 3 }],
      onPreview,
    })

    await user.click(screen.getByTestId('thumb-preview'))

    expect(onPreview).toHaveBeenCalledWith({
      bvid: 'BV1zz',
      title: 'A watched video',
      page: 3,
      aid: 42,
    })
  })

  it('omits the preview button for entries without bvid', () => {
    renderList({ entries: [{ ...entry, bvid: '' }], onPreview: vi.fn() })

    expect(screen.queryByTestId('thumb-preview')).toBeNull()
  })

  it('omits aid for non-archive entries', async () => {
    const onPreview = vi.fn()
    const { user } = renderList({
      entries: [{ ...entry, aid: 0 }],
      onPreview,
    })

    await user.click(screen.getByTestId('thumb-preview'))

    expect(onPreview.mock.calls[0][0].aid).toBeUndefined()
  })

  it('falls back to its own scroller height without a scroll parent', () => {
    renderList()

    const scroller = document.querySelector('[data-virtuoso-scroller]')!
    expect(scroller).toHaveAttribute('data-rides-scroll-parent', 'no')
    expect(scroller).toHaveAttribute('data-own-height', '100%')
  })
  it('renders the checkbox only when onToggle is provided', async () => {
    renderList()
    expect(screen.queryByTestId('batch-select')).toBeNull()

    const onToggle = vi.fn()
    const first = renderList({ onToggle, selected: new Set(['other:1']) })
    expect(screen.getByTestId('batch-select')).toHaveAttribute(
      'aria-checked',
      'false',
    )
    first.unmount()

    const { user } = renderList({
      onToggle,
      selected: new Set([`${entry.bvid}:${entry.cid}`]),
    })
    expect(screen.getByTestId('batch-select')).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await user.click(screen.getByTestId('batch-select'))
    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(onToggle.mock.calls[0][0]).toBe(entry)
  })
})
