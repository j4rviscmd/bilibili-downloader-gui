/**
 * HistoryList suite.
 *
 * Loading/empty states render synchronously. The populated path goes
 * through a react-virtuoso stub that executes itemContent directly —
 * happy-dom cannot give Virtuoso a viewport. Per-entry rendering/actions
 * are covered by HistoryItem.test.tsx.
 */

import type { HistoryEntry } from '@/features/history/model/historySlice'
import { renderWithProviders } from '@/test/test-utils'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import HistoryList from './HistoryList'

// Same Virtuoso stand-in as FavoriteList.test.tsx: renders every item
// through itemContent, since happy-dom gives Virtuoso no viewport.
vi.mock('react-virtuoso', () => ({
  Virtuoso: ({
    data,
    itemContent,
  }: {
    data: unknown[]
    itemContent: (index: number, item: unknown) => React.ReactNode
  }) => (
    <div data-virtuoso-scroller data-testid="virtuoso-scroller">
      {data.map((item, i) => (
        <div key={i}>{itemContent(i, item)}</div>
      ))}
    </div>
  ),
}))

const entry: HistoryEntry = {
  id: '1',
  title: 'A downloaded video',
  bvid: 'BV1xx',
  url: 'https://www.bilibili.com/video/BV1xx',
  downloadedAt: new Date().toISOString(),
  status: 'completed',
}

describe('HistoryList', () => {
  it('shows the loading state while fetching', () => {
    renderWithProviders(<HistoryList entries={[]} loading onDelete={vi.fn()} />)

    expect(screen.getByText('init.initializing')).toBeInTheDocument()
  })

  it('keeps the list mounted while refreshing with existing entries (issue #560)', () => {
    // A refresh (page re-becoming visible) sets loading=true briefly; the
    // list must NOT swap to the loading placeholder, or the Virtuoso
    // remounts and the scroll position resets. In jsdom Virtuoso renders
    // no items (zero height), so assert on its scroller element instead.
    renderWithProviders(
      <HistoryList entries={[entry]} loading onDelete={vi.fn()} />,
    )

    expect(screen.queryByText('init.initializing')).not.toBeInTheDocument()
    expect(screen.getByTestId('virtuoso-scroller')).toBeInTheDocument()
  })

  it('shows the empty state when there are no entries', () => {
    renderWithProviders(
      <HistoryList entries={[]} loading={false} onDelete={vi.fn()} />,
    )

    expect(screen.getByText('history.empty')).toBeInTheDocument()
  })

  it('mounts the virtualized scroller when entries exist', () => {
    renderWithProviders(
      <HistoryList entries={[entry]} loading={false} onDelete={vi.fn()} />,
    )

    expect(
      document.querySelector('[data-virtuoso-scroller]'),
    ).toBeInTheDocument()
  })
  it('gives only bvid-bearing entries a checkbox and reports toggles', async () => {
    const onToggle = vi.fn()
    const { user } = renderWithProviders(
      <HistoryList
        entries={[entry, { ...entry, id: '2', bvid: undefined }]}
        loading={false}
        onDelete={vi.fn()}
        onToggle={onToggle}
        selected={new Set(['1'])}
      />,
    )
    const boxes = screen.getAllByTestId('batch-select')

    expect(boxes).toHaveLength(1)
    expect(boxes[0]).toHaveAttribute('aria-checked', 'true')
    await user.click(boxes[0])

    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(onToggle.mock.calls[0][0]).toBe(entry)
  })

  it('reports a preview target with the page parsed from the url', async () => {
    const onPreview = vi.fn()
    const { user } = renderWithProviders(
      <HistoryList
        entries={[
          {
            ...entry,
            url: 'https://www.bilibili.com/video/BV1xx?p=2',
          },
        ]}
        loading={false}
        onDelete={vi.fn()}
        onPreview={onPreview}
      />,
    )

    await user.click(screen.getByTestId('thumb-preview'))

    expect(onPreview).toHaveBeenCalledWith({
      bvid: 'BV1xx',
      title: 'A downloaded video',
      page: 2,
    })
  })

  it('omits the preview button for entries without bvid', () => {
    renderWithProviders(
      <HistoryList
        entries={[{ ...entry, bvid: undefined }]}
        loading={false}
        onDelete={vi.fn()}
        onPreview={vi.fn()}
      />,
    )

    expect(screen.queryByTestId('thumb-preview')).toBeNull()
  })

  it('renders no checkbox without onToggle', () => {
    renderWithProviders(
      <HistoryList
        entries={[entry]}
        loading={false}
        onDelete={vi.fn()}
        selected={new Set(['1'])}
      />,
    )

    expect(screen.queryByTestId('batch-select')).toBeNull()
  })
})
