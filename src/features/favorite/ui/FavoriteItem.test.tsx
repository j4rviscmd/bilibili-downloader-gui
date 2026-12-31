/**
 * FavoriteItem suite.
 *
 * Pure presentational entry card: asserts rendered metadata (thumbnail,
 * duration badge, uploader, play/collect counts), the deleted-video state,
 * and the copy / download interactions. Toast is mocked locally.
 */

import type { FavoriteVideo } from '@/features/favorite/types'
import { renderWithProviders } from '@/test/test-utils'
import { fireEvent, screen } from '@testing-library/react'
import type { Mock } from 'vitest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

import { toast } from '@/shared/ui/toast'
import FavoriteItem from './FavoriteItem'

const toastSuccess = toast.success as unknown as Mock
const toastError = toast.error as unknown as Mock

const video: FavoriteVideo = {
  id: 1,
  bvid: 'BV1xx411c7XD',
  page: 1,
  title: 'Sample Favorite',
  cover: 'https://img.example/cover.jpg',
  duration: 3725, // 1:02:05
  attr: 0,
  link: 'https://www.bilibili.com/video/BV1x',
  playCount: 1234567,
  collectCount: 543,
  upper: { mid: 42, name: 'uploader', face: 'https://img.example/face.jpg' },
}

const writeText = vi.fn().mockResolvedValue(undefined)

function renderVideo(
  overrides: Partial<FavoriteVideo> = {},
  props: Partial<Parameters<typeof FavoriteItem>[0]> = {},
) {
  const onDownload = vi.fn()
  const utils = renderWithProviders(
    <FavoriteItem
      video={{ ...video, ...overrides }}
      onDownload={onDownload}
      {...props}
    />,
  )
  return { ...utils, onDownload }
}

describe('FavoriteItem', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders title, uploader, url and formatted metadata', () => {
    renderVideo()

    expect(screen.getByText('Sample Favorite')).toBeInTheDocument()
    expect(
      screen.getByRole('link', {
        name: 'https://www.bilibili.com/video/BV1xx411c7XD',
      }),
    ).toBeInTheDocument()
    // 1:02:05 duration badge
    expect(screen.getByText('1:02:05')).toBeInTheDocument()
    // 1.2M plays / 543 collects
    expect(screen.getByText('1.2M favorite.plays')).toBeInTheDocument()
    expect(screen.getByText('543 favorite.collects')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'uploader' })).toHaveAttribute(
      'href',
      '/playlist?url=https%3A%2F%2Fspace.bilibili.com%2F42%2Fvideo',
    )
  })

  it('renders the cover and uploader avatar when provided', () => {
    renderVideo()

    expect(
      screen.getByRole('img', { name: 'Sample Favorite' }),
    ).toHaveAttribute('src', 'https://img.example/cover.jpg')
    expect(screen.getByRole('img', { name: 'uploader' })).toHaveAttribute(
      'src',
      'https://img.example/face.jpg',
    )
  })

  it('frames the thumbnail 16:9 at a fixed h-20 height', () => {
    renderVideo()

    // Design constraint: landscape (aspect-video) thumb while h-20 (and
    // shrink-0 in the flex row) keeps the row height unchanged from the
    // former size-20 square.
    const frame = screen
      .getByRole('img', { name: 'Sample Favorite' })
      .closest('div')
    expect(frame).toHaveClass('aspect-video', 'h-20', 'shrink-0')
  })

  it('falls back to placeholders when cover and avatar are missing', () => {
    renderVideo({ cover: '', upper: { ...video.upper, face: '' } })

    expect(screen.queryByRole('img')).toBeNull()
  })

  it('marks deleted videos and keeps them rendered', () => {
    renderVideo({ attr: 2 })

    expect(screen.getByText('favorite.videoDeleted')).toBeInTheDocument()
    expect(screen.getByText('Sample Favorite')).toBeInTheDocument()
  })

  it('links to the first part even when the entry reports several parts', () => {
    renderVideo({ page: 2 })

    expect(
      screen.getByRole('link', {
        name: 'https://www.bilibili.com/video/BV1xx411c7XD',
      }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', {
        name: 'https://www.bilibili.com/video/BV1xx411c7XD?p=2',
      }),
    ).toBeNull()
  })

  it('renders no stray bracket in the uploader row', () => {
    const { container } = renderVideo()

    expect(container.textContent).not.toContain(']')
  })

  it('renders the checkbox only when onToggle is provided', () => {
    const { unmount } = renderVideo()
    expect(screen.queryByTestId('batch-select')).toBeNull()
    unmount()

    renderVideo({}, { onToggle: vi.fn(), selected: true })
    expect(screen.getByTestId('batch-select')).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  it('invokes onToggle from the checkbox', async () => {
    const onToggle = vi.fn()
    const { user } = renderVideo({}, { onToggle })

    await user.click(screen.getByTestId('batch-select'))

    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it('copies the URL to the clipboard and toasts success', async () => {
    const { user } = renderVideo()
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    await user.click(screen.getByTitle('history.copyUrl'))

    await vi.waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        'https://www.bilibili.com/video/BV1xx411c7XD',
      ),
    )
    expect(toastSuccess).toHaveBeenCalledWith('history.copySuccess')
  })

  it('toasts an error when the clipboard write fails', async () => {
    const { user } = renderVideo()
    // Clipboard stub must be installed AFTER render (happy-dom quirk)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    })

    await user.click(screen.getByTitle('history.copyUrl'))

    await vi.waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('history.copyFailed'),
    )
  })

  it('invokes onDownload from the download button', async () => {
    const { user, onDownload } = renderVideo()

    await user.click(screen.getByRole('button', { name: 'favorite.download' }))

    expect(onDownload).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }))
  })

  it('disables the download button and explains why when disabled', async () => {
    const { user } = renderWithProviders(
      <FavoriteItem video={video} onDownload={vi.fn()} disabled />,
    )

    const button = screen.getByRole('button', {
      name: 'favorite.download',
    })
    expect(button).toBeDisabled()
    // Hover the wrapper span (the trigger) so the reason tooltip opens
    await user.hover(button)
    // Radix may keep re-rendering the portal content; at least one instance
    // of the reason text must be present.
    expect(
      await screen.findAllByText('video.download_in_progress'),
    ).not.toHaveLength(0)
  })
})

describe('FavoriteItem preview overlay', () => {
  it('invokes onPreview from the thumbnail overlay', async () => {
    const onPreview = vi.fn()
    const { user } = renderVideo({}, { onPreview })

    await user.click(screen.getByTestId('thumb-preview'))

    expect(onPreview).toHaveBeenCalledTimes(1)
  })

  it('omits the overlay without onPreview or for deleted videos', () => {
    const { unmount } = renderVideo()
    expect(screen.queryByTestId('thumb-preview')).toBeNull()
    unmount()

    renderVideo({ attr: 2 }, { onPreview: vi.fn() })
    expect(screen.queryByTestId('thumb-preview')).toBeNull()
  })
})

describe('FavoriteItem remove button', () => {
  it('is absent without an onRemove handler', () => {
    renderVideo()
    expect(screen.queryByTestId('favorite-remove')).not.toBeInTheDocument()
  })

  it('reports the video through onRemove, including deleted videos', () => {
    const onRemove = vi.fn()
    const { unmount } = renderVideo({}, { onRemove })
    expect(screen.getByTestId('favorite-remove')).toHaveAttribute(
      'title',
      'favorite.removeFromFolder',
    )
    fireEvent.click(screen.getByTestId('favorite-remove'))
    expect(onRemove).toHaveBeenCalledWith(video)
    unmount()

    renderVideo({ attr: 9 }, { onRemove })
    expect(screen.getByTestId('favorite-remove')).toBeInTheDocument()
  })
})
