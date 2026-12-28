import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { resetFavoriteStateCache } from '@/features/favorite/model/favoriteStateCache'
import { setUser } from '@/features/user/userSlice'
import { mockInvoke, renderWithProviders } from '@/test/test-utils'
import type { VideoSearchEntry } from '../types'
import { VideoCardGrid } from './VideoCardGrid'

const entry: VideoSearchEntry = {
  bvid: 'BV1De411p77r',
  title: 'Search hit',
  cover: 'https://i0.hdslb.com/bfs/archive/x.jpg',
  author: 'up主',
  play: 1037655,
  duration: 287,
  typeid: '193',
  typename: 'MV',
}

const NOON_UTC = 1589976000

describe('VideoCardGrid', () => {
  it.each(['default', 'featured'] as const)(
    'renders the upload date in the %s card meta row',
    (variant) => {
      renderWithProviders(
        <VideoCardGrid
          entries={[{ ...entry, pubdate: NOON_UTC }]}
          variant={variant}
        />,
      )

      const metaRow = screen.getByText('up主').parentElement!
      expect(within(metaRow).getByText('2020/05/20')).toBeVisible()
    },
  )

  it('omits the date when pubdate is missing, null or zero', () => {
    renderWithProviders(
      <VideoCardGrid
        entries={[
          entry,
          { ...entry, bvid: 'BV1zero', pubdate: 0 },
          { ...entry, bvid: 'BV1null', pubdate: null },
        ]}
      />,
    )

    expect(screen.queryByText(/^\d{4}\/\d{2}\/\d{2}$/)).toBeNull()
    expect(screen.getAllByText('up主')).toHaveLength(3)
  })
})

describe('VideoCardGrid favorited star', () => {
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

  beforeEach(() => {
    vi.clearAllMocks()
    resetFavoriteStateCache()
  })

  it('marks only the favorited cards, only for logged-in users', async () => {
    mockInvoke.mockResolvedValue([42])
    const { store, unmount } = renderWithProviders(
      <VideoCardGrid
        entries={[
          { ...entry, aid: 42 },
          { ...entry, aid: 0 },
        ]}
      />,
    )
    expect(screen.queryAllByTestId('favorited-star')).toHaveLength(0)
    expect(mockInvoke).not.toHaveBeenCalled()
    unmount()

    store.dispatch(setUser(loggedIn))
    renderWithProviders(
      <VideoCardGrid
        entries={[
          { ...entry, aid: 42 },
          { ...entry, bvid: 'BV2', aid: 43 },
        ]}
      />,
    )

    const stars = await screen.findAllByTestId('favorited-star')
    expect(stars).toHaveLength(1)
    expect(stars[0].closest('li')!.dataset.bvid).toBe(entry.bvid)
    expect(mockInvoke).toHaveBeenCalledTimes(1)
    expect(mockInvoke).toHaveBeenCalledWith('fetch_favorited_video_ids', {
      mid: 7,
    })
  })
})
