/**
 * FavoriteAddButton suite.
 *
 * Logged-out guard, default-folder state loading, one-click add to the
 * default folder only, favorited + disabled when in any folder, toast
 * naming the folder, and revert + error toast on failure.
 */

import { store } from '@/app/store'
import { reset } from '@/features/favorite/model/favoriteSlice'
import {
  cacheFavoriteFolders,
  getFavoriteFoldersFromCache,
  resetFavoriteStateCache,
} from '@/features/favorite/model/favoriteStateCache'
import type { User } from '@/features/user/types'
import { setUser } from '@/features/user/userSlice'
import { mockInvoke, renderWithProviders } from '@/test/test-utils'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import FavoriteAddButton from './FavoriteAddButton'
// Manual deferred: tsconfig lib < es2024 has no Promise.withResolvers.
function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const toastMock = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
}))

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

const loggedOutUser: User = {
  ...loggedInUser(7),
  data: { ...loggedInUser(7).data, isLogin: false },
}

const notFavorited = [
  { id: 11, title: 'Default', mediaCount: 1, isDefault: true, favState: 0 },
  { id: 22, title: 'Seen', mediaCount: 3, isDefault: false, favState: 0 },
]

const favoritedElsewhere = [
  { id: 11, title: 'Default', mediaCount: 1, isDefault: true, favState: 0 },
  { id: 22, title: 'Seen', mediaCount: 3, isDefault: false, favState: 1 },
]

function seedUser(user: User) {
  store.dispatch(setUser(user))
}

describe('FavoriteAddButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetFavoriteStateCache()
    store.dispatch(reset())
    mockInvoke.mockResolvedValue(undefined)
    seedUser(loggedInUser(7))
  })

  it('renders nothing when logged out', () => {
    seedUser(loggedOutUser)
    mockInvoke.mockResolvedValue(notFavorited)

    const { queryByTestId } = renderWithProviders(
      <FavoriteAddButton aid={42} />,
    )

    expect(queryByTestId('favorite-add')).toBeNull()
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('adds to the default folder only and then disables itself', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(notFavorited)
        : Promise.resolve(undefined),
    )
    const { user } = renderWithProviders(<FavoriteAddButton aid={42} />)

    const button = await screen.findByTestId('favorite-add')
    expect(mockInvoke).toHaveBeenCalledWith('fetch_video_favorite_folders', {
      mid: 7,
      rid: 42,
    })
    expect(button).toHaveTextContent('favorite.add')
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(button).toHaveProperty('disabled', false)

    await user.click(button)

    expect(mockInvoke).toHaveBeenCalledWith('deal_favorite', {
      rid: 42,
      addMediaIds: [11],
      delMediaIds: [],
    })
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'))
    expect(button).toHaveTextContent('favorite.added')
    expect(button).toHaveProperty('disabled', true)
    expect(toastMock.success).toHaveBeenCalledWith('favorite.addedToFolder')
  })

  it('shows favorited and disabled when another folder holds the video', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(favoritedElsewhere)
        : Promise.resolve(undefined),
    )
    renderWithProviders(<FavoriteAddButton aid={42} />)

    const button = await screen.findByTestId('favorite-add')
    expect(button).toHaveTextContent('favorite.added')
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(button).toHaveProperty('disabled', true)

    fireEvent.click(button)

    expect(mockInvoke).not.toHaveBeenCalledWith(
      'deal_favorite',
      expect.anything(),
    )
    expect(toastMock.success).not.toHaveBeenCalled()
  })

  it('explains via tooltip why the favorited button is disabled', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(favoritedElsewhere)
        : Promise.resolve(undefined),
    )
    const { user } = renderWithProviders(<FavoriteAddButton aid={42} />)

    const button = await screen.findByTestId('favorite-add')
    await user.hover(button)

    expect(
      await screen.findAllByText('favorite.removeInList'),
    ).not.toHaveLength(0)
  })

  it('reverts and toasts an error when the write fails', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(notFavorited)
        : Promise.reject('ERR::FAV_LIMIT_REACHED'),
    )
    const { user } = renderWithProviders(<FavoriteAddButton aid={42} />)

    const button = await screen.findByTestId('favorite-add')
    await user.click(button)

    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith('favorite.limitReached'),
    )
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(button).toHaveProperty('disabled', false)
    expect(toastMock.success).not.toHaveBeenCalled()
  })

  it('restores only the failed folder and keeps a concurrently-updated other folder', async () => {
    const write = deferred<void>()
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(notFavorited)
        : write.promise,
    )
    const { user } = renderWithProviders(<FavoriteAddButton aid={42} />)

    const button = await screen.findByTestId('favorite-add')
    await user.click(button)

    // Another folder's write lands while the default-folder add is in flight.
    act(() => {
      cacheFavoriteFolders(7, 42, [
        { ...notFavorited[0]!, favState: 1 },
        { ...notFavorited[1]!, favState: 1 },
      ])
    })

    await act(async () => write.reject(new Error('ERR::FAV_FAILED')))
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith('favorite.failed'),
    )
    expect(getFavoriteFoldersFromCache(7, 42)).toEqual([
      { ...notFavorited[0]!, favState: 0 },
      { ...notFavorited[1]!, favState: 1 },
    ])
  })

  it('keeps the tooltip reachable by keyboard while the button is disabled', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(favoritedElsewhere)
        : Promise.resolve(undefined),
    )
    renderWithProviders(<FavoriteAddButton aid={42} />)

    const button = await screen.findByTestId('favorite-add')
    expect(button.parentElement).toHaveAttribute('tabindex', '0')
  })

  it('is not wrapper-focusable while actionable', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(notFavorited)
        : Promise.resolve(undefined),
    )
    renderWithProviders(<FavoriteAddButton aid={42} />)

    const button = await screen.findByTestId('favorite-add')
    expect(button.parentElement).not.toHaveAttribute('tabindex')
  })
})
