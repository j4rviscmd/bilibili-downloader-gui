import type { QueuePartRow as QueuePartRowModel } from '@/shared/queue'
import { renderWithProviders } from '@/test/test-utils'
import { act, screen, within } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { QueueSection } from './QueueSection'

// Minimal Virtuoso stand-in (same shape as FavoriteList.test.tsx):
// happy-dom cannot give Virtuoso a viewport, so the stub renders every
// item through itemContent and exposes the row count for assertions.
vi.mock('react-virtuoso', () => ({
  Virtuoso: ({
    data,
    itemContent,
    customScrollParent,
  }: {
    data: unknown[]
    itemContent: (index: number, item: unknown) => React.ReactNode
    customScrollParent?: HTMLElement | undefined
  }) => (
    <div
      data-virtuoso-scroller
      data-virtuoso-count={data.length}
      data-rides-scroll-parent={customScrollParent ? 'yes' : 'no'}
    >
      {data.map((item, i) => (
        <div key={i}>{itemContent(i, item)}</div>
      ))}
    </div>
  ),
}))

function rows(count: number): QueuePartRowModel[] {
  return Array.from({ length: count }, (_, i) => ({
    item: {
      downloadId: `parent-p${i + 1}`,
      kind: 'part',
      parentId: 'parent',
      videoId: 'BV1',
      partIndex: i + 1,
      title: `Row ${i + 1}`,
      thumbnailUrl: null,
      status: 'pending',
      enqueuedAtMs: 0,
    },
    status: 'pending',
    percentage: 0,
    isRetrying: false,
    progressEntries: [],
  }))
}

const rowRoots = () => screen.getAllByTestId('queue-part-row')

/**
 * Swaps the section's rows on demand: RTL's `rerender` drops the store
 * provider that `renderWithProviders` wraps around the tree.
 */
function Swappable({
  before,
  after,
  onSwap,
}: {
  before: QueuePartRowModel[]
  after: QueuePartRowModel[]
  onSwap: (swap: () => void) => void
}) {
  const [current, setCurrent] = useState(before)
  useEffect(() => onSwap(() => setCurrent(after)), [after, onSwap])
  return <QueueSection sectionKey="section_queued" rows={current} />
}

describe('QueueSection', () => {
  it('renders every row directly while the section is small', () => {
    renderWithProviders(
      <QueueSection sectionKey="section_queued" rows={rows(3)} />,
    )

    expect(rowRoots()).toHaveLength(3)
    expect(screen.queryByTestId('queue-section-scroll')).not.toBeInTheDocument()
    expect(screen.queryByText('#2')).toBeInTheDocument()
  })

  it('renders rows through Virtuoso inside a bounded scroll box once the section is large', () => {
    renderWithProviders(
      <QueueSection sectionKey="section_queued" rows={rows(60)} />,
    )

    const box = screen.getByTestId('queue-section-scroll')
    expect(box).toHaveStyle({ maxHeight: '416px', overflowY: 'auto' })
    const scroller = box.querySelector('[data-virtuoso-scroller]')!
    expect(scroller).toHaveAttribute('data-virtuoso-count', '60')
    expect(scroller).toHaveAttribute('data-rides-scroll-parent', 'yes')
    expect(rowRoots()).toHaveLength(60)
    expect(screen.getByText('#1')).toBeInTheDocument()
    expect(screen.getByText('#60')).toBeInTheDocument()
  })

  it('returns to plain rows with renumbered positions once the section shrinks', () => {
    let swap: (() => void) | undefined
    renderWithProviders(
      <Swappable
        before={rows(60)}
        after={rows(2)}
        onSwap={(s) => {
          swap = s
        }}
      />,
    )
    expect(screen.getByTestId('queue-section-scroll')).toBeInTheDocument()

    act(() => swap?.())

    expect(screen.queryByTestId('queue-section-scroll')).not.toBeInTheDocument()
    expect(screen.queryByText('#60')).not.toBeInTheDocument()
    expect(rowRoots()).toHaveLength(2)
    expect(
      rowRoots().map((row) => within(row).getByText(/^#\d+$/).textContent),
    ).toEqual(['#1', '#2'])
  })

  it('collapses and re-expands from the header chevron', async () => {
    const { user } = renderWithProviders(
      <QueueSection sectionKey="section_queued" rows={rows(3)} />,
    )

    const toggle = screen.getByRole('button', { name: 'queue.section_queued' })
    const body = toggle.closest('section')!.lastElementChild!
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(body).not.toHaveAttribute('hidden')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(body).toHaveAttribute('hidden')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(body).not.toHaveAttribute('hidden')
  })
})
