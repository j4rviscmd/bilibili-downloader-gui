/**
 * favoriteStateCache unit suite.
 *
 * Covers the membership snapshot loader: per-account request scoping,
 * reconciliation of per-video folder entries recorded while the ID request
 * was in flight, retry after a failed load, and the unknown-folder removal
 * invalidation.
 */

import { mockInvoke } from '@/test/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  cacheFavoriteFolders,
  clearFavoriteVideos,
  getFavoritedVideoIds,
  loadFavoritedVideoIds,
  resetFavoriteStateCache,
  subscribeFavoriteStateCache,
} from './favoriteStateCache'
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

const folder = (id: number, favState: number) => ({
  id,
  title: `Folder ${id}`,
  mediaCount: 1,
  isDefault: id === 11,
  favState,
})

beforeEach(() => {
  vi.clearAllMocks()
  resetFavoriteStateCache()
  mockInvoke.mockResolvedValue([])
})

describe('loadFavoritedVideoIds', () => {
  it('scopes pending requests per account', async () => {
    const a = deferred<number[]>()
    const b = deferred<number[]>()
    mockInvoke.mockImplementation((_cmd: string, args: { mid: number }) =>
      args.mid === 7 ? a.promise : b.promise,
    )

    void loadFavoritedVideoIds(7)
    void loadFavoritedVideoIds(8)
    expect(mockInvoke).toHaveBeenCalledTimes(2)

    a.resolve([42])
    await vi.waitFor(() => expect(getFavoritedVideoIds(7)).not.toBeNull())
    // Account 8 must not inherit account 7's snapshot while its own request
    // is still pending.
    expect(getFavoritedVideoIds(8)).toBeNull()
    b.resolve([43])
    await vi.waitFor(() => expect(getFavoritedVideoIds(8)).not.toBeNull())
    expect(getFavoritedVideoIds(8)!.has(43)).toBe(true)
    expect(getFavoritedVideoIds(8)!.has(42)).toBe(false)
  })

  it('reconciles per-video folder states recorded during the request', async () => {
    const ids = deferred<number[]>()
    mockInvoke.mockImplementation(() => ids.promise)

    const pending = loadFavoritedVideoIds(7)
    // Toggle one video into a folder and another out while the request flies.
    cacheFavoriteFolders(7, 42, [folder(11, 1)])
    cacheFavoriteFolders(7, 43, [folder(11, 0)])

    ids.resolve([42, 43])
    await pending

    const loaded = getFavoritedVideoIds(7)!
    expect(loaded.has(42)).toBe(true)
    expect(loaded.has(43)).toBe(false)
  })

  it('does not cache a failure as an empty set and retries', async () => {
    mockInvoke.mockRejectedValueOnce('ERR::NETWORK')

    await loadFavoritedVideoIds(7)

    expect(getFavoritedVideoIds(7)).toBeNull()

    mockInvoke.mockResolvedValue([42])
    await loadFavoritedVideoIds(7)
    expect(mockInvoke).toHaveBeenCalledTimes(2)
    expect(getFavoritedVideoIds(7)!.has(42)).toBe(true)
  })
})

describe('clearFavoriteVideos', () => {
  it('invalidates and reloads the snapshot when no folder cache exists', async () => {
    mockInvoke.mockResolvedValue([42])
    await loadFavoritedVideoIds(7)
    expect(getFavoritedVideoIds(7)!.has(42)).toBe(true)

    clearFavoriteVideos(7, 11, [42])
    await vi.waitFor(() => expect(getFavoritedVideoIds(7)).not.toBeNull())

    // The reloaded snapshot decides membership — the id is not blindly
    // deleted since the video may live in another folder.
    expect(getFavoritedVideoIds(7)!.has(42)).toBe(true)
  })

  it('updates the cached folder state when it exists', async () => {
    mockInvoke.mockResolvedValue([42])
    await loadFavoritedVideoIds(7)
    cacheFavoriteFolders(7, 42, [folder(11, 1), folder(22, 0)])

    clearFavoriteVideos(7, 11, [42])

    expect(getFavoritedVideoIds(7)!.has(42)).toBe(false)
  })
})

describe('subscribeFavoriteStateCache', () => {
  it('notifies listeners when the snapshot changes', async () => {
    const listener = vi.fn()
    const unsubscribe = subscribeFavoriteStateCache(listener)
    mockInvoke.mockResolvedValue([42])

    await loadFavoritedVideoIds(7)

    expect(listener).toHaveBeenCalled()
    unsubscribe()
  })
})
