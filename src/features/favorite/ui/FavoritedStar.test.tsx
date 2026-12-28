import { store } from '@/app/store'
import { reset as resetFavorite } from '@/features/favorite/model/favoriteSlice'
import {
  cacheFavoriteFolders,
  clearFavoriteVideos,
  resetFavoriteStateCache,
} from '@/features/favorite/model/favoriteStateCache'
import type { User } from '@/features/user/types'
import { setUser } from '@/features/user/userSlice'
import { mockInvoke, renderWithProviders } from '@/test/test-utils'
import { act, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import FavoritedStar from './FavoritedStar'

const toastMock = vi.hoisted(() => ({ error: vi.fn(), warning: vi.fn() }))
vi.mock('@/shared/ui/toast', () => ({ toast: toastMock }))

const loggedInUser = (mid: number): User => ({
  code: 0,
  message: '',
  ttl: 0,
  data: {
    mid,
    uname: 'bilibili-user',
    isLogin: true,
    wbiImg: { imgUrl: '', subUrl: '' },
  },
  hasCookie: true,
})

describe('FavoritedStar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetFavoriteStateCache()
    store.dispatch(resetFavorite())
    mockInvoke.mockResolvedValue(undefined)
    store.dispatch(setUser(loggedInUser(7)))
  })

  it('renders nothing while logged out and never fetches', () => {
    store.dispatch(
      setUser({
        ...loggedInUser(7),
        data: { ...loggedInUser(7).data, isLogin: false },
      }),
    )

    const { container } = renderWithProviders(<FavoritedStar aid={42} />)

    expect(container).toBeEmptyDOMElement()
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('loads the favorited ids once and marks only those videos', async () => {
    mockInvoke.mockResolvedValue([42])
    renderWithProviders(
      <>
        <FavoritedStar aid={42} />
        <FavoritedStar aid={43} />
      </>,
    )

    expect(await screen.findAllByTestId('favorited-star')).toHaveLength(1)
    expect(mockInvoke).toHaveBeenCalledTimes(1)
    expect(mockInvoke).toHaveBeenCalledWith('fetch_favorited_video_ids', {
      mid: 7,
    })
  })

  it('follows a picker toggle for the same video without refetching', async () => {
    mockInvoke.mockResolvedValue([42])
    renderWithProviders(
      <>
        <div data-aid="42">
          <FavoritedStar aid={42} />
        </div>
        <div data-aid="43">
          <FavoritedStar aid={43} />
        </div>
      </>,
    )
    await screen.findAllByTestId('favorited-star')

    act(() => {
      cacheFavoriteFolders(7, 43, [
        {
          id: 11,
          title: 'Default',
          mediaCount: 1,
          isDefault: true,
          favState: 1,
        },
      ])
      cacheFavoriteFolders(7, 42, [
        {
          id: 11,
          title: 'Default',
          mediaCount: 1,
          isDefault: true,
          favState: 0,
        },
      ])
    })

    expect(
      document.querySelector('[data-aid="43"] [data-testid="favorited-star"]'),
    ).not.toBeNull()
    expect(
      document.querySelector('[data-aid="42"] [data-testid="favorited-star"]'),
    ).toBeNull()
    expect(mockInvoke).toHaveBeenCalledTimes(1)
  })

  it('clears the marker when the video is removed from its only folder', async () => {
    mockInvoke.mockResolvedValue([42])
    renderWithProviders(<FavoritedStar aid={42} />)
    await screen.findAllByTestId('favorited-star')
    act(() => {
      cacheFavoriteFolders(7, 42, [
        {
          id: 11,
          title: 'Default',
          mediaCount: 1,
          isDefault: true,
          favState: 1,
        },
      ])
    })

    act(() => clearFavoriteVideos(7, 11, [42]))

    expect(screen.queryByTestId('favorited-star')).toBeNull()
  })

  it('keeps the marker when the video is still in another folder', async () => {
    mockInvoke.mockResolvedValue([42])
    renderWithProviders(<FavoritedStar aid={42} />)
    await screen.findAllByTestId('favorited-star')
    act(() => {
      cacheFavoriteFolders(7, 42, [
        {
          id: 11,
          title: 'Default',
          mediaCount: 1,
          isDefault: true,
          favState: 1,
        },
        {
          id: 22,
          title: 'Other',
          mediaCount: 1,
          isDefault: false,
          favState: 1,
        },
      ])
    })

    act(() => clearFavoriteVideos(7, 11, [42]))

    expect(screen.getByTestId('favorited-star')).toBeInTheDocument()
  })

  it('reloads the favorited ids after the cache resets', async () => {
    mockInvoke.mockResolvedValue([42])
    renderWithProviders(<FavoritedStar aid={42} />)
    await screen.findAllByTestId('favorited-star')

    mockInvoke.mockResolvedValue([])
    act(() => resetFavoriteStateCache())

    await waitFor(() =>
      expect(screen.queryByTestId('favorited-star')).toBeNull(),
    )
    expect(mockInvoke).toHaveBeenCalledTimes(2)
  })

  it('shows no star and no toast when the ids cannot be loaded', async () => {
    mockInvoke.mockRejectedValue('ERR::FAV_FAILED')
    renderWithProviders(<FavoritedStar aid={42} />)

    await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('favorited-star')).toBeNull()
    expect(toastMock.error).not.toHaveBeenCalled()
  })

  it('exposes an accessible label for the favorited marker', async () => {
    mockInvoke.mockResolvedValue([42])
    renderWithProviders(<FavoritedStar aid={42} />)

    const star = await screen.findByTestId('favorited-star')
    expect(star).toHaveAttribute('role', 'img')
    expect(star).toHaveAttribute('aria-label', 'favorite.favorited_star_label')
  })
})
