/**
 * FavoriteButton suite.
 *
 * Logged-out guard, folder state loading on open, optimistic toggle with
 * revert + toast on failure, folder cache invalidation, and the per-video /
 * per-account cache keys.
 */

import { store } from '@/app/store'
import { reset, setFolders } from '@/features/favorite/model/favoriteSlice'
import {
  cacheFavoriteFolders,
  resetFavoriteStateCache,
} from '@/features/favorite/model/favoriteStateCache'
import type { User } from '@/features/user/types'
import { setUser } from '@/features/user/userSlice'
import { mockInvoke, renderWithProviders } from '@/test/test-utils'
import { act, screen, waitFor } from '@testing-library/react'
import { type UserEvent } from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import FavoriteButton from './FavoriteButton'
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

const loggedOutUser: User = {
  ...loggedInUser(7),
  data: { ...loggedInUser(7).data, isLogin: false },
}

const folders = [
  { id: 11, title: 'Default', mediaCount: 1, isDefault: true, favState: 0 },
  { id: 22, title: 'Seen', mediaCount: 3, isDefault: false, favState: 1 },
]

function seedUser(user: User) {
  store.dispatch(setUser(user))
}

function row(folderId: number): HTMLElement {
  const el = document.querySelector(
    `[data-testid="favorite-folder-row"][data-folder-id="${folderId}"]`,
  )
  expect(el, `expected folder row ${folderId}`).toBeTruthy()
  return el as HTMLElement
}

async function openPicker(user: UserEvent) {
  await user.click(screen.getByTestId('favorite-button'))
  return (await screen.findAllByTestId('favorite-folder-row'))[0]
}

describe('FavoriteButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetFavoriteStateCache()
    store.dispatch(reset())
    mockInvoke.mockResolvedValue(undefined)
    seedUser(loggedInUser(7))
  })

  it('renders nothing when logged out', () => {
    seedUser(loggedOutUser)

    const { queryByTestId } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )

    expect(queryByTestId('favorite-button')).toBeNull()
  })

  it('loads folder states on open and toggles a folder', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(folders)
        : Promise.resolve(undefined),
    )
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="labeled" />,
    )
    expect(screen.getByText('favorite.add')).toBeInTheDocument()

    await openPicker(user)
    expect(mockInvoke).toHaveBeenCalledWith('fetch_video_favorite_folders', {
      mid: 7,
      rid: 42,
    })
    expect(row(11).dataset.checked).toBe('false')
    expect(screen.getByText('favorite.added')).toBeInTheDocument()
    expect(row(11).dataset.default).toBe('true')
    expect(row(22).dataset.default).toBe('false')
    expect(screen.getByText('Default')).toBeInTheDocument()
    expect(screen.getByText('Seen')).toBeInTheDocument()

    await user.click(row(11))

    expect(mockInvoke).toHaveBeenCalledWith('deal_favorite', {
      rid: 42,
      addMediaIds: [11],
      delMediaIds: [],
    })
    expect(row(11).dataset.checked).toBe('true')
  })

  it('removes from a folder when unchecking', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(folders)
        : Promise.resolve(undefined),
    )
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )

    await openPicker(user)
    await user.click(row(22))

    expect(mockInvoke).toHaveBeenCalledWith('deal_favorite', {
      rid: 42,
      addMediaIds: [],
      delMediaIds: [22],
    })
    expect(row(22).dataset.checked).toBe('false')
  })

  it('reverts and toasts on failure', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(folders)
        : Promise.reject('ERR::FAV_LIMIT_REACHED'),
    )
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )

    await openPicker(user)
    await user.click(row(11))

    expect(row(11).dataset.checked).toBe('false')
    expect(toastMock.error).toHaveBeenCalledWith('favorite.limitReached')
  })

  it('explains a missing csrf token', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(folders)
        : Promise.reject('ERR::FAV_CSRF_MISSING'),
    )
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )

    await openPicker(user)
    await user.click(row(11))

    expect(toastMock.error).toHaveBeenCalledWith('favorite.csrfMissing')
  })

  it('logs out instead of toasting when the error is an expired session', async () => {
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(folders)
        : Promise.reject('ERR::UNAUTHORIZED'),
    )
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )

    await openPicker(user)
    await user.click(row(11))

    expect(toastMock.error).not.toHaveBeenCalled()
    expect(toastMock.warning).toHaveBeenCalledWith('login.session_expired')
    expect(screen.queryByTestId('favorite-button')).toBeNull()
  })

  it('toasts and keeps the picker open when loading the folders fails', async () => {
    mockInvoke.mockRejectedValue('ERR::FAV_FAILED')
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )

    await user.click(screen.getByTestId('favorite-button'))

    expect(screen.getByText('favorite.pickerTitle')).toBeInTheDocument()
    expect(screen.getByText('favorite.loading')).toBeInTheDocument()
    expect(screen.queryAllByTestId('favorite-folder-row')).toHaveLength(0)
    expect(toastMock.error).toHaveBeenCalledWith('favorite.failed')
  })

  it('retries the load the next time the picker opens', async () => {
    mockInvoke
      .mockRejectedValueOnce('ERR::FAV_FAILED')
      .mockResolvedValue(folders)
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )

    await user.click(screen.getByTestId('favorite-button'))
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledTimes(1))
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByText('favorite.pickerTitle')).toBeNull(),
    )
    await user.click(screen.getByTestId('favorite-button'))

    expect(await screen.findAllByTestId('favorite-folder-row')).toHaveLength(2)
  })

  it('renders no text label in the icon variant', () => {
    renderWithProviders(<FavoriteButton aid={42} variant="icon" />)

    expect(screen.queryByText('favorite.add')).not.toBeInTheDocument()
  })

  it('invalidates the favorites page folders after a write', async () => {
    store.dispatch(
      setFolders([
        { id: 11, title: 'Default', mediaCount: 1, isDefault: true },
      ]),
    )
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(folders)
        : Promise.resolve(undefined),
    )
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )

    await openPicker(user)
    await user.click(row(11))

    expect(store.getState().favorite.folders).toEqual([])
  })

  it('prefetches the folder states on mount when asked', async () => {
    mockInvoke.mockResolvedValue(folders)
    renderWithProviders(<FavoriteButton aid={42} variant="labeled" prefetch />)

    await waitFor(() =>
      expect(screen.getByTestId('favorite-button')).toHaveTextContent(
        /^favorite\.added$/,
      ),
    )
    expect(mockInvoke).toHaveBeenCalledWith('fetch_video_favorite_folders', {
      mid: 7,
      rid: 42,
    })
  })

  it('drops a stale star when the cache resets and refetches on its own', async () => {
    mockInvoke.mockResolvedValue(folders)
    renderWithProviders(<FavoriteButton aid={42} variant="labeled" prefetch />)
    await waitFor(() =>
      expect(screen.getByTestId('favorite-button')).toHaveTextContent(
        /^favorite\.added$/,
      ),
    )

    mockInvoke.mockResolvedValue([
      { id: 11, title: 'Default', mediaCount: 1, isDefault: true, favState: 0 },
    ])
    act(() => resetFavoriteStateCache())

    await waitFor(() =>
      expect(screen.getByTestId('favorite-button')).toHaveTextContent(
        /^favorite\.add$/,
      ),
    )
    expect(
      mockInvoke.mock.calls.filter(
        ([cmd]) => cmd === 'fetch_video_favorite_folders',
      ),
    ).toHaveLength(2)
  })

  it('follows a reset without refetching when it does not prefetch', async () => {
    mockInvoke.mockResolvedValue(folders)
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )
    await openPicker(user)
    expect(screen.getByTestId('favorite-button')).toHaveAttribute(
      'aria-label',
      'favorite.added',
    )

    act(() => resetFavoriteStateCache())

    expect(screen.getByTestId('favorite-button')).toHaveAttribute(
      'aria-label',
      'favorite.add',
    )
    expect(screen.queryAllByTestId('favorite-folder-row')).toHaveLength(0)
  })

  it('re-syncs a stale picker from the shared cache on open', async () => {
    mockInvoke.mockResolvedValue(folders)
    const { user } = renderWithProviders(
      <>
        <FavoriteButton aid={42} variant="icon" />
        <FavoriteButton aid={42} variant="icon" />
      </>,
    )
    const [first, second] = screen.getAllByTestId('favorite-button')
    const close = async () => {
      await user.keyboard('{Escape}')
      await waitFor(() =>
        expect(screen.queryAllByTestId('favorite-folder-row')).toHaveLength(0),
      )
    }

    await user.click(first)
    await screen.findAllByTestId('favorite-folder-row')
    await user.click(row(11))
    await close()

    await user.click(second)
    await screen.findAllByTestId('favorite-folder-row')
    expect(row(11).dataset.checked).toBe('true')
    await close()

    await user.click(first)
    await screen.findAllByTestId('favorite-folder-row')
    await user.click(row(11))
    await close()

    await user.click(second)
    await screen.findAllByTestId('favorite-folder-row')
    expect(row(11).dataset.checked).toBe('false')
    expect(
      mockInvoke.mock.calls.filter(
        ([cmd]) => cmd === 'fetch_video_favorite_folders',
      ),
    ).toHaveLength(1)
  })

  it('keeps a toggled folder when a second, older folder response lands late', async () => {
    const pending: Array<(value: typeof folders) => void> = []
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? new Promise((resolve) => pending.push(resolve))
        : Promise.resolve(undefined),
    )
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" prefetch />,
    )
    await user.click(screen.getByTestId('favorite-button'))
    expect(pending).toHaveLength(2)

    await act(async () => pending[0](folders))
    await user.click(row(11))
    expect(row(11).dataset.checked).toBe('true')

    await act(async () => pending[1](folders))
    expect(row(11).dataset.checked).toBe('true')
  })

  it('disables the checkboxes while a toggle is pending', async () => {
    const write = deferred<void>()
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(folders)
        : write.promise,
    )
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )

    await openPicker(user)
    const checkbox = row(11).querySelector('[role="checkbox"]')!
    await user.click(row(11))

    expect(checkbox).toHaveProperty('disabled', true)
    expect(row(11)).toHaveAttribute('data-checked', 'true')

    await user.click(row(22))
    expect(
      mockInvoke.mock.calls.filter(([cmd]) => cmd === 'deal_favorite'),
    ).toHaveLength(1)

    await act(async () => write.resolve())
    await waitFor(() => expect(checkbox).toHaveProperty('disabled', false))
  })

  it('restores only the failed folder and keeps a concurrently-updated other folder', async () => {
    const write = deferred<void>()
    mockInvoke.mockImplementation((cmd: string) =>
      cmd === 'fetch_video_favorite_folders'
        ? Promise.resolve(folders)
        : write.promise,
    )
    const { user } = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )

    await openPicker(user)
    await user.click(row(11))
    expect(row(11)).toHaveAttribute('data-checked', 'true')

    // Another folder's write lands while this one is in flight.
    act(() => {
      cacheFavoriteFolders(7, 42, [
        { ...folders[0]!, favState: 1 },
        { ...folders[1]!, favState: 1 },
      ])
    })

    await act(async () => write.reject(new Error('ERR::FAV_FAILED')))
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith('favorite.failed'),
    )
    expect(row(11)).toHaveAttribute('data-checked', 'false')
    expect(row(22)).toHaveAttribute('data-checked', 'true')
  })

  it('does not refetch a cached video', async () => {
    mockInvoke.mockResolvedValue(folders)
    const first = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )
    await openPicker(first.user)
    first.unmount()

    const second = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )
    await openPicker(second.user)

    expect(
      mockInvoke.mock.calls.filter(
        ([cmd]) => cmd === 'fetch_video_favorite_folders',
      ),
    ).toHaveLength(1)
  })

  it('uses a separate cache per account', async () => {
    mockInvoke.mockResolvedValue(folders)
    const first = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )
    await openPicker(first.user)
    first.unmount()

    seedUser(loggedInUser(8))
    const second = renderWithProviders(
      <FavoriteButton aid={42} variant="icon" />,
    )
    await openPicker(second.user)

    expect(
      mockInvoke.mock.calls.filter(
        ([cmd]) => cmd === 'fetch_video_favorite_folders',
      ),
    ).toHaveLength(2)
  })

  it('drops the folder state when the video changes under a mounted button', async () => {
    mockInvoke.mockResolvedValue(folders)
    const { user, rerender } = renderWithProviders(
      <FavoriteButton aid={42} variant="labeled" />,
    )
    await openPicker(user)
    expect(screen.getByText('favorite.added')).toBeInTheDocument()

    rerender(
      <Provider store={store}>
        <MemoryRouter>
          <FavoriteButton aid={43} variant="labeled" />
        </MemoryRouter>
      </Provider>,
    )
    expect(screen.getByText('favorite.add')).toBeInTheDocument()
    await user.click(screen.getByTestId('favorite-button'))
    await openPicker(user)

    expect(mockInvoke).toHaveBeenCalledWith('fetch_video_favorite_folders', {
      mid: 7,
      rid: 43,
    })
  })
})
