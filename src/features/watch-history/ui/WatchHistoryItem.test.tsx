/**
 * WatchHistoryItem suite.
 *
 * Presentational entry row: metadata, progress bar width, copy toast and
 * the download callback (incl. the disabled tooltip wiring).
 */

import { store } from '@/app/store'
import { setUser } from '@/features/user/userSlice'
import { renderWithProviders } from '@/test/test-utils'
import { screen } from '@testing-library/react'
import type { Mock } from 'vitest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { WatchHistoryEntry } from '../types'
import { WatchHistoryItem } from './WatchHistoryItem'

vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

import { toast } from '@/shared/ui/toast'

const toastSuccess = toast.success as unknown as Mock

const entry: WatchHistoryEntry = {
  title: 'Watched Video',
  cover: 'https://img.example/cover.jpg',
  aid: 42,
  bvid: 'BV1yy',
  cid: 1,
  page: 1,
  viewAt: Math.floor((Date.now() - 2 * 24 * 3600 * 1000) / 1000),
  duration: 2000,
  progress: 1000, // exactly 50%
  url: 'https://www.bilibili.com/video/BV1yy',
}

const writeText = vi.fn().mockResolvedValue(undefined)

function renderEntry(
  overrides: Partial<WatchHistoryEntry> = {},
  props: Partial<Parameters<typeof WatchHistoryItem>[0]> = {},
) {
  const onDownload = vi.fn()
  const utils = renderWithProviders(
    <WatchHistoryItem
      entry={{ ...entry, ...overrides }}
      onDownload={onDownload}
      {...props}
    />,
  )
  return { ...utils, onDownload }
}

describe('WatchHistoryItem', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders title, url and thumbnail', () => {
    renderEntry()

    expect(screen.getByText('Watched Video')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: entry.url })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Watched Video' })).toHaveAttribute(
      'src',
      entry.cover,
    )
  })

  it('frames the thumbnail 16:9 at a fixed h-20 height', () => {
    renderEntry()

    // Design constraint: landscape (aspect-video) thumb while h-20 (and
    // shrink-0 in the flex row) keeps the row height unchanged from the
    // former size-20 square.
    const frame = screen
      .getByRole('img', { name: 'Watched Video' })
      .closest('div')
    expect(frame).toHaveClass('aspect-video', 'h-20', 'shrink-0')
  })

  it('shows the short duration and the relative view time', () => {
    renderEntry()

    expect(screen.getByText('33:20')).toBeInTheDocument()
    expect(screen.getByText('watchHistory.time.daysAgo')).toBeInTheDocument()
  })

  it('sizes the progress bar from progress/duration', () => {
    renderEntry()

    const bar = document.querySelector<HTMLElement>('.bg-gradient-to-r')
    expect(bar).not.toBeNull()
    expect(bar!.style.width).toBe('50%')
  })

  it('copies the URL and toasts success', async () => {
    const { user } = renderEntry()
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    await user.click(screen.getByTitle('history.copyUrl'))

    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(entry.url))
    expect(toastSuccess).toHaveBeenCalledWith('history.copySuccess')
  })

  it('invokes onDownload with the entry', async () => {
    const { user, onDownload } = renderEntry()

    await user.click(
      screen.getByRole('button', { name: 'watchHistory.download' }),
    )

    expect(onDownload).toHaveBeenCalledWith(entry)
  })

  it('disables the download button when disabled', () => {
    renderWithProviders(
      <WatchHistoryItem entry={entry} onDownload={vi.fn()} disabled />,
    )

    expect(
      screen.getByRole('button', { name: 'watchHistory.download' }),
    ).toBeDisabled()
  })
})

describe('WatchHistoryItem preview overlay', () => {
  it('invokes onPreview from the thumbnail overlay', async () => {
    const onPreview = vi.fn()
    const { user } = renderEntry({}, { onPreview })

    await user.click(screen.getByTestId('thumb-preview'))

    expect(onPreview).toHaveBeenCalledTimes(1)
  })

  it('omits the overlay without onPreview', () => {
    renderEntry()

    expect(screen.queryByTestId('thumb-preview')).toBeNull()
  })
})

describe('WatchHistoryItem favorite button', () => {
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

  it('shows the star for archive entries only', () => {
    store.dispatch(setUser(loggedIn))
    const { unmount } = renderEntry({ aid: 42 })
    expect(screen.getByTestId('favorite-button')).toBeInTheDocument()
    unmount()

    renderEntry({ aid: 0 })
    expect(screen.queryByTestId('favorite-button')).not.toBeInTheDocument()
  })
})
