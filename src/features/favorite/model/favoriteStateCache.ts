/**
 * Session-scoped cache of favorite state, shared by every star.
 *
 * Two stores, both keyed per account so nothing leaks across logins:
 * - per-video folder lists (`${mid}:${rid}`), the picker's source of truth
 * - the avids of every favorited video, loaded once per account so list
 *   cards can show a marker with no request per card
 * It is an external store: a toggle or a reset re-renders every subscriber.
 */

import { fetchFavoritedVideoIds } from '../api/favoriteApi'
import type { FavoriteFolder } from '../types'

const cache = new Map<string, FavoriteFolder[]>()
const listeners = new Set<() => void>()

const key = (mid: number, rid: number) => `${mid}:${rid}`

const notify = () => listeners.forEach((listener) => listener())

export function getFavoriteFoldersFromCache(
  mid: number,
  rid: number,
): FavoriteFolder[] | undefined {
  return cache.get(key(mid, rid))
}

export function subscribeFavoriteStateCache(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

let favorited: { owner: number; ids: ReadonlySet<number> } | null = null
const favoritedRequests = new Map<number, Promise<void>>()

export function cacheFavoriteFolders(
  mid: number,
  rid: number,
  folders: FavoriteFolder[],
): void {
  const id = key(mid, rid)
  if (cache.get(id) === folders) return
  cache.set(id, folders)
  if (favorited?.owner === mid) {
    const ids = new Set(favorited.ids)
    const starred = folders.some((f) => f.favState === 1)
    if (starred) ids.add(rid)
    else ids.delete(rid)
    favorited = { owner: mid, ids }
  }
  notify()
}

/**
 * Marks the videos as no longer in `folderId` after a successful removal.
 *
 * A video without cached folder state may still live in other folders, so
 * its membership snapshot is invalidated and reloaded instead of deleting
 * the id from the marker set.
 */
export function clearFavoriteVideos(
  mid: number,
  folderId: number,
  rids: number[],
): void {
  if (rids.length === 0) return
  let unknownFolders = false
  for (const rid of rids) {
    const folders = cache.get(key(mid, rid))
    if (folders) {
      const next = folders.map((f) =>
        f.id === folderId ? { ...f, favState: 0 } : f,
      )
      cache.set(key(mid, rid), next)
      if (favorited?.owner === mid) {
        const ids = new Set(favorited.ids)
        if (next.some((f) => f.favState === 1)) ids.add(rid)
        else ids.delete(rid)
        favorited = { owner: mid, ids }
      }
    } else {
      unknownFolders = true
    }
  }
  if (unknownFolders && favorited?.owner === mid) {
    favorited = null
    void loadFavoritedVideoIds(mid)
  }
  notify()
}

export function resetFavoriteStateCache(): void {
  cache.clear()
  favorited = null
  notify()
}

export function getFavoritedVideoIds(
  owner: number,
): ReadonlySet<number> | null {
  return favorited?.owner === owner ? favorited.ids : null
}

/**
 * Loads every favorited avid once per account; concurrent callers for the
 * same account share one request, and a failed request stays retryable.
 */
export function loadFavoritedVideoIds(owner: number): Promise<void> {
  if (favorited?.owner === owner) return Promise.resolve()
  let request = favoritedRequests.get(owner)
  if (!request) {
    request = fetchFavoritedVideoIds(owner)
      .then((ids) => {
        const merged = new Set(ids)
        // Reconcile per-video folder states recorded while the request was
        // in flight — they are newer than the fetched snapshot
        for (const [k, folders] of cache) {
          const [entryOwner, rid] = k.split(':').map(Number)
          if (entryOwner !== owner) continue
          if (folders.some((f) => f.favState === 1)) merged.add(rid)
          else merged.delete(rid)
        }
        favorited = { owner, ids: merged }
      })
      .finally(() => {
        favoritedRequests.delete(owner)
        notify()
      })
    favoritedRequests.set(owner, request)
  }
  // Never surface the rejection: a failed load just leaves the snapshot
  // unloaded so the next call retries
  return request.catch(() => {})
}
