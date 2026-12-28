import { store } from '@/app/store'
import { setUser } from '@/features/user/userSlice'
import type { Video } from '@/features/video'
import { mockInvoke, renderWithProviders } from '@/test/test-utils'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import VideoHeroCard from './VideoHeroCard'

const video: Video = {
  title: 'Video',
  bvid: 'BV1',
  isLimitedQuality: false,
  contentType: 'video',
  ownerName: 'Uploader',
  pubdate: 1700000000,
  parts: [
    {
      part: 'P1',
      defaultTitle: 'Video P1',
      page: 1,
      cid: 1,
      duration: 60,
      videoQualities: [],
      audioQualities: [],
      thumbnail: { url: 'https://img.example/t.jpg' },
      subtitles: [],
    },
  ],
}

const collection = { id: 587216, title: '拾枝杂谈', mid: 37737161, count: 10 }

describe('VideoHeroCard collection link', () => {
  it('renders the collection link only when the video belongs to one', () => {
    const onOpenCollection = vi.fn()
    const { unmount } = renderWithProviders(
      <VideoHeroCard video={video} onOpenCollection={onOpenCollection} />,
    )
    expect(screen.queryByTestId('collection-link')).not.toBeInTheDocument()
    unmount()

    renderWithProviders(
      <VideoHeroCard
        video={{ ...video, collection }}
        onOpenCollection={onOpenCollection}
      />,
    )
    const link = screen.getByTestId('collection-link')
    expect(link).toHaveTextContent('search.collection_link')
    fireEvent.click(link)
    expect(onOpenCollection).toHaveBeenCalledWith(collection)
  })

  it('omits the link without a handler', () => {
    renderWithProviders(<VideoHeroCard video={{ ...video, collection }} />)
    expect(screen.queryByTestId('collection-link')).not.toBeInTheDocument()
  })
})

describe('VideoHeroCard favorite button', () => {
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

  it('renders a labeled star for a video with an aid, not for bangumi or a missing aid', async () => {
    store.dispatch(setUser(loggedIn))
    mockInvoke.mockResolvedValue([
      { id: 11, title: 'Default', mediaCount: 1, isDefault: true, favState: 1 },
    ])
    const { unmount } = renderWithProviders(
      <VideoHeroCard video={{ ...video, aid: 42 }} />,
    )
    await waitFor(() =>
      expect(screen.getByTestId('favorite-button')).toHaveTextContent(
        'favorite.added',
      ),
    )
    expect(mockInvoke).toHaveBeenCalledWith('fetch_video_favorite_folders', {
      mid: 7,
      rid: 42,
    })
    unmount()

    renderWithProviders(<VideoHeroCard video={video} />)
    expect(screen.queryByTestId('favorite-button')).not.toBeInTheDocument()
    unmount()

    renderWithProviders(
      <VideoHeroCard video={{ ...video, aid: 42, contentType: 'bangumi' }} />,
    )
    expect(screen.queryByTestId('favorite-button')).not.toBeInTheDocument()
  })
})
