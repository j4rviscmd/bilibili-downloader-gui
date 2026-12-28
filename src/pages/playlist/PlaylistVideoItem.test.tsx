import { store } from '@/app/store'
import type { PlaylistVideo } from '@/features/playlist'
import { setUser } from '@/features/user/userSlice'
import { renderWithProviders } from '@/test/test-utils'
import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import PlaylistVideoItem from './PlaylistVideoItem'

const parts = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    cid: (i + 1) * 100,
    page: i + 1,
    title: `Part ${i + 1}`,
    duration: 60 + i,
  }))

function video(overrides: Partial<PlaylistVideo> = {}): PlaylistVideo {
  return {
    bvid: 'BV1',
    aid: 1,
    title: 'Video one',
    cover: 'https://img.example/c.jpg',
    duration: 125,
    pubdate: 1700000000,
    viewCount: 12345,
    partCount: 2,
    parts: parts(2),
    ...overrides,
  }
}

function renderItem(
  overrides: Partial<PlaylistVideo> = {},
  props: Partial<Parameters<typeof PlaylistVideoItem>[0]> = {},
) {
  const handlers = {
    onToggleVideo: vi.fn(),
    onToggleExpanded: vi.fn(),
    onTogglePart: vi.fn(),
    onToggleShowAll: vi.fn(),
    onOpenInSearch: vi.fn(),
  }
  renderWithProviders(
    <PlaylistVideoItem
      video={video(overrides)}
      expanded={false}
      selectedPages={new Set()}
      showAll={false}
      {...handlers}
      {...props}
    />,
  )
  return handlers
}

describe('PlaylistVideoItem', () => {
  it('toggles the whole video from the row checkbox and opens it in search', () => {
    const handlers = renderItem()
    fireEvent.click(screen.getByTestId('batch-select'))
    expect(handlers.onToggleVideo).toHaveBeenCalledWith('BV1')
    fireEvent.click(screen.getByTestId('playlist-open-in-search'))
    expect(handlers.onOpenInSearch).toHaveBeenCalledWith('BV1')
    expect(screen.getByTestId('playlist-toggle-parts')).toHaveTextContent(
      'playlist.parts_count',
    )
  })

  it('renders the part list when expanded and toggles a part', () => {
    const handlers = renderItem({}, { expanded: true })
    const rows = screen.getAllByTestId('playlist-part')
    expect(rows).toHaveLength(2)
    fireEvent.click(rows[1])
    expect(handlers.onTogglePart).toHaveBeenCalledWith('BV1', 2)
  })

  it('keeps the part checkbox focusable and toggles through one click path', () => {
    const handlers = renderItem({}, { expanded: true })
    const checkbox = screen.getByRole('checkbox', { name: 'P2 Part 2' })
    expect(checkbox).not.toHaveAttribute('tabindex', '-1')
    fireEvent.click(checkbox)
    expect(handlers.onTogglePart).toHaveBeenCalledTimes(1)
    expect(handlers.onTogglePart).toHaveBeenCalledWith('BV1', 2)
  })

  it('marks a partially selected video as indeterminate', () => {
    renderItem({}, { selectedPages: new Set([1]) })
    expect(screen.getByTestId('batch-select')).toHaveAttribute(
      'data-state',
      'indeterminate',
    )
  })

  it('checks the row when every part is selected', () => {
    renderItem({}, { selectedPages: new Set([1, 2]) })
    expect(screen.getByTestId('batch-select')).toHaveAttribute(
      'data-state',
      'checked',
    )
  })

  it('stays indeterminate when partCount is unknown even with a selection', () => {
    renderItem(
      { partCount: null, parts: null },
      { selectedPages: new Set([1]) },
    )
    expect(screen.getByTestId('batch-select')).toHaveAttribute(
      'data-state',
      'indeterminate',
    )
  })

  it('shows the fetch button when parts are unknown', () => {
    const handlers = renderItem({ partCount: null, parts: null })
    fireEvent.click(screen.getByTestId('playlist-fetch-parts'))
    expect(handlers.onToggleExpanded).toHaveBeenCalledWith('BV1')
    expect(screen.queryByTestId('playlist-part')).not.toBeInTheDocument()
  })

  it('disables the fetch button while the parts are loading', () => {
    renderItem({ partCount: null, parts: null }, { partsStatus: 'loading' })
    const button = screen.getByTestId('playlist-fetch-parts')
    expect(button).toBeDisabled()
    expect(button).toHaveTextContent('playlist.fetching_parts')
  })

  it('shows the failure state with a retry title', () => {
    const handlers = renderItem(
      { partCount: null, parts: null },
      { partsStatus: 'error' },
    )
    const button = screen.getByTestId('playlist-fetch-parts')
    expect(button).toHaveTextContent('playlist.parts_failed')
    expect(button).toHaveAttribute('title', 'playlist.parts_failed')
    fireEvent.click(button)
    expect(handlers.onToggleExpanded).toHaveBeenCalledWith('BV1')
  })

  it('shows up to 8 part rows and a show-more link', () => {
    const handlers = renderItem(
      { partCount: 10, parts: parts(10) },
      { expanded: true },
    )
    expect(screen.getAllByTestId('playlist-part')).toHaveLength(8)
    fireEvent.click(screen.getByTestId('playlist-show-more-parts'))
    expect(handlers.onToggleShowAll).toHaveBeenCalledWith('BV1')
  })

  it('shows every part once showAll is set', () => {
    renderItem(
      { partCount: 10, parts: parts(10) },
      { expanded: true, showAll: true },
    )
    expect(screen.getAllByTestId('playlist-part')).toHaveLength(10)
    expect(
      within(screen.getByTestId('playlist-video')).getByText('Part 10'),
    ).toBeTruthy()
  })
})

describe('PlaylistVideoItem favorite button', () => {
  const loggedIn = {
    code: 0,
    message: '',
    ttl: 0,
    data: {
      mid: 7,
      uname: 'bilibili-user',
      isLogin: true,
      wbiImg: { imgUrl: '', subUrl: '' },
    },
    hasCookie: true,
  }

  it('shows the star next to the search link for videos with an aid', () => {
    store.dispatch(setUser(loggedIn))
    renderItem({ aid: 42 })
    expect(screen.getByTestId('favorite-button')).toBeInTheDocument()
  })

  it('hides the star when the video has no aid', () => {
    store.dispatch(setUser(loggedIn))
    renderItem({ aid: 0 })
    expect(screen.queryByTestId('favorite-button')).not.toBeInTheDocument()
  })
})
