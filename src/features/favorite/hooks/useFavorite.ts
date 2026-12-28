/**
 * Favorite feature hooks.
 *
 * Provides custom hooks for managing Bilibili favorites.
 */

import { interceptInvokeError } from '@/app/lib/invokeErrorHandler'
import type { RootState } from '@/app/store'
import { store } from '@/app/store'
import {
  fetchFavoriteFolders as apiFetchFolders,
  fetchFavoriteVideos as apiFetchVideos,
} from '@/features/favorite/api/favoriteApi'
import type { FavoriteVideoListResponse } from '@/features/favorite/types'
import { logger } from '@/shared/lib/logger'
import { toast } from '@/shared/ui/toast'
import { useCallback, useEffect, useRef } from 'react'
import { useSelector } from 'react-redux'
import {
  appendVideos,
  reset,
  setError,
  setFolders,
  setFoldersLoading,
  setLoading,
  setSelectedFolder,
  setVideos,
} from '../model/favoriteSlice'

const PAGE_SIZE = 20

/**
 * Wraps an async operation with error handling.
 *
 * Handles both Error instances and Tauri invoke string errors.
 */
async function withErrorHandling<T>(
  callback: () => Promise<T>,
  onSuccess?: (result: T) => void,
): Promise<T | null> {
  try {
    const result = await callback()
    store.dispatch(setError(null))
    onSuccess?.(result)
    return result
  } catch (err) {
    const message = await interceptInvokeError(store, err)
    if (message) {
      store.dispatch(setError(message))
      toast.error(message)
    }
    return null
  }
}

/**
 * Custom hook for managing Bilibili favorites.
 *
 * On mount, fetches the user's favorite folders (skipping if already
 * cached) and auto-selects the first folder. Exposes folder selection,
 * video pagination, and a full refresh operation.
 *
 * @param mid - Bilibili member ID, or `null` when logged out
 * @returns Favorite state combined with action functions
 *
 * @example
 * ```typescript
 * const { folders, videos, selectFolder, loadMore, refresh } =
 *   useFavorite(userMid)
 * ```
 */
export function useFavorite(mid: number | null) {
  const state = useSelector((state: RootState) => state.favorite)
  const prevFoldersLength = useRef(state.folders.length)

  /**
   * Fetches favorite folders on mount and again whenever the cached list is
   * emptied (`invalidateFolders` after a write). Skips if folders are cached.
   */
  useEffect(() => {
    if (!mid) {
      store.dispatch(reset())
      return
    }

    const { folders: cachedFolders } = store.getState().favorite
    if (cachedFolders.length > 0) {
      return
    }

    const loadFolders = async () => {
      store.dispatch(setFoldersLoading(true))
      const result = await withErrorHandling(
        () => apiFetchFolders(mid),
        (folders) => {
          store.dispatch(setFolders(folders))
          if (folders.length > 0 && !state.selectedFolderId) {
            store.dispatch(setSelectedFolder(folders[0].id))
          }
        },
      )
      if (!result) {
        store.dispatch(setFoldersLoading(false))
      }
    }

    loadFolders()
  }, [mid, state.folders.length])

  /**
   * Reloads the selected folder's videos when the folder list is emptied by
   * `invalidateFolders` after a write from another page — the selected id
   * did not change, so the videos effect alone would keep stale rows.
   */
  useEffect(() => {
    const wasInvalidated =
      prevFoldersLength.current > 0 && state.folders.length === 0
    prevFoldersLength.current = state.folders.length
    if (!mid || !wasInvalidated || !state.selectedFolderId) return

    store.dispatch(setLoading(true))
    void withErrorHandling(
      () => apiFetchVideos(state.selectedFolderId!, 1, PAGE_SIZE),
      (response) => {
        store.dispatch(setVideos(response))
      },
    )
  }, [mid, state.folders.length])

  /**
   * Fetches videos when selected folder changes.
   */
  useEffect(() => {
    if (!state.selectedFolderId) {
      return
    }

    store.dispatch(setLoading(true))
    withErrorHandling(
      () => apiFetchVideos(state.selectedFolderId!, 1, PAGE_SIZE),
      (response) => {
        store.dispatch(setVideos(response))
        store.dispatch(setLoading(false))
      },
    )
  }, [state.selectedFolderId])

  /**
   * Selects a folder and loads its videos.
   */
  const selectFolder = useCallback((folderId: number) => {
    logger.debug(`useFavorite: Selecting folder id=${folderId}`)
    store.dispatch(setSelectedFolder(folderId))
  }, [])

  /**
   * Loads more videos (pagination).
   */
  const loadMore = useCallback(async () => {
    if (!state.selectedFolderId || !state.hasMore || state.loading) {
      return
    }

    logger.debug(
      `useFavorite: Loading more videos, page=${state.currentPage + 1}`,
    )
    store.dispatch(setLoading(true))
    const nextPage = state.currentPage + 1
    const result = await withErrorHandling(
      () => apiFetchVideos(state.selectedFolderId!, nextPage, PAGE_SIZE),
      (response: FavoriteVideoListResponse) => {
        store.dispatch(appendVideos(response))
      },
    )
    if (result) {
      store.dispatch(setLoading(false))
    }
  }, [state.selectedFolderId, state.hasMore, state.loading, state.currentPage])

  /**
   * Refreshes both folders and videos.
   */
  const refresh = useCallback(async () => {
    if (!mid) {
      return
    }

    logger.info('useFavorite: Refreshing favorites')
    store.dispatch(setFoldersLoading(true))
    const foldersResult = await withErrorHandling(
      () => apiFetchFolders(mid),
      (folders) => {
        store.dispatch(setFolders(folders))
        const currentExists = folders.some(
          (f) => f.id === state.selectedFolderId,
        )
        if (!currentExists) {
          if (folders.length > 0) {
            store.dispatch(setSelectedFolder(folders[0].id))
          } else {
            store.dispatch(reset())
          }
        }
      },
    )
    if (!foldersResult) {
      store.dispatch(setFoldersLoading(false))
      return
    }

    const { folders: latestFolders, selectedFolderId: latestFolderId } =
      store.getState().favorite
    if (latestFolderId && latestFolders.some((f) => f.id === latestFolderId)) {
      store.dispatch(setLoading(true))
      await withErrorHandling(
        () => apiFetchVideos(latestFolderId, 1, PAGE_SIZE),
        (response) => {
          store.dispatch(setVideos(response))
        },
      )
    }
  }, [mid, state.selectedFolderId])

  return {
    ...state,
    selectFolder,
    loadMore,
    refresh,
  }
}

/**
 * Formats duration in seconds to MM:SS or HH:MM:SS format.
 */
export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }
  return `${minutes}:${secs.toString().padStart(2, '0')}`
}

/**
 * Formats play count to abbreviated string (e.g., "1.2M", "500K").
 */
export function formatPlayCount(count: number): string {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M`
  }
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万`
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`
  }
  return count.toString()
}
