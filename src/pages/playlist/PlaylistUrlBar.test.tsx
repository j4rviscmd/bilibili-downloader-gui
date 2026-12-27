import { expandShortUrl } from '@/features/video/api/expandShortUrl'
import { renderWithProviders } from '@/test/test-utils'
import { act, fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PlaylistUrlBar } from './PlaylistUrlBar'

vi.mock('@/features/video/api/expandShortUrl', () => ({
  expandShortUrl: vi.fn(),
}))

function renderBar(initialUrl: string | null = null) {
  const onOpenPlaylist = vi.fn()
  const onOpenVideo = vi.fn()
  renderWithProviders(
    <PlaylistUrlBar
      initialUrl={initialUrl}
      onOpenPlaylist={onOpenPlaylist}
      onOpenVideo={onOpenVideo}
    />,
  )
  return { onOpenPlaylist, onOpenVideo }
}

const submit = (value: string) => {
  fireEvent.change(screen.getByRole('textbox'), { target: { value } })
  fireEvent.submit(screen.getByRole('textbox').closest('form')!)
}

describe('PlaylistUrlBar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  it('hands a collection link to the playlist page', () => {
    const { onOpenPlaylist, onOpenVideo } = renderBar()
    submit('https://space.bilibili.com/37737161/lists?sid=587216')
    expect(onOpenPlaylist).toHaveBeenCalledWith(
      'https://space.bilibili.com/37737161/lists?sid=587216',
    )
    expect(onOpenVideo).not.toHaveBeenCalled()
  })

  it('hands a video link to the search page', () => {
    const { onOpenPlaylist, onOpenVideo } = renderBar()
    submit('https://www.bilibili.com/video/BV11V4y1s7zi')
    expect(onOpenVideo).toHaveBeenCalledWith(
      'https://www.bilibili.com/video/BV11V4y1s7zi',
    )
    expect(onOpenPlaylist).not.toHaveBeenCalled()
  })

  it('shows the format error for anything else', () => {
    const { onOpenPlaylist, onOpenVideo } = renderBar()
    submit('https://space.bilibili.com/37737161')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'validation.video.url.space',
    )
    expect(onOpenPlaylist).not.toHaveBeenCalled()
    expect(onOpenVideo).not.toHaveBeenCalled()
  })

  it('expands a short link before handing the playlist over', async () => {
    vi.mocked(expandShortUrl).mockResolvedValue(
      'https://space.bilibili.com/37737161/lists?sid=587216',
    )
    const { onOpenPlaylist, onOpenVideo } = renderBar()
    await act(async () => {
      submit('https://b23.tv/abc123')
    })
    expect(expandShortUrl).toHaveBeenCalledWith('https://b23.tv/abc123')
    expect(onOpenPlaylist).toHaveBeenCalledWith(
      'https://space.bilibili.com/37737161/lists?sid=587216',
    )
    expect(onOpenVideo).not.toHaveBeenCalled()
  })

  it('shows the expand failure for a broken short link', async () => {
    vi.mocked(expandShortUrl).mockRejectedValue(new Error('network'))
    const { onOpenPlaylist, onOpenVideo } = renderBar()
    await act(async () => {
      submit('https://b23.tv/abc123')
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'validation.video.url.short_url_expand_failed',
    )
    expect(onOpenPlaylist).not.toHaveBeenCalled()
    expect(onOpenVideo).not.toHaveBeenCalled()
  })

  it('starts from the current playlist url and clears the error on typing', () => {
    renderBar('https://space.bilibili.com/37737161/lists?sid=587216')
    expect(screen.getByRole('textbox')).toHaveValue(
      'https://space.bilibili.com/37737161/lists?sid=587216',
    )
    submit('https://space.bilibili.com/37737161')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'x' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
