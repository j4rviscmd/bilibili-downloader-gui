/**
 * Favorite API functions.
 *
 * Provides Tauri invoke wrappers for Bilibili favorite APIs.
 */

import { interceptInvokeError } from '@/app/lib/invokeErrorHandler'
import { store } from '@/app/store'
import i18n from '@/i18n'
import { mapBackendError } from '@/shared/lib/mapBackendError'
import { toast } from '@/shared/ui/toast'
import { invoke } from '@tauri-apps/api/core'

import type { FavoriteFolder, FavoriteVideoListResponse } from '../types'

/**
 * Fetches all favorite folders for the logged-in user.
 *
 * @param mid - User's member ID
 * @returns List of favorite folders
 * @throws Error if cookies are unavailable or API request fails
 */
export async function fetchFavoriteFolders(
  mid: number,
): Promise<FavoriteFolder[]> {
  return invoke<FavoriteFolder[]>('fetch_favorite_folders', { mid })
}

/**
 * Fetches videos from a specific favorite folder with pagination.
 *
 * @param mediaId - Favorite folder ID
 * @param pageNum - Page number (1-indexed)
 * @param pageSize - Number of items per page (max 20)
 * @returns Paginated list of videos with metadata
 * @throws Error if cookies are unavailable or API request fails
 */
export async function fetchFavoriteVideos(
  mediaId: number,
  pageNum: number,
  pageSize: number,
): Promise<FavoriteVideoListResponse> {
  return invoke<FavoriteVideoListResponse>('fetch_favorite_videos', {
    mediaId,
    pageNum,
    pageSize,
  })
}

export async function fetchVideoFavoriteFolders(
  mid: number,
  rid: number,
): Promise<FavoriteFolder[]> {
  return invoke<FavoriteFolder[]>('fetch_video_favorite_folders', { mid, rid })
}

export async function fetchFavoritedVideoIds(mid: number): Promise<number[]> {
  return invoke<number[]>('fetch_favorited_video_ids', { mid })
}

export async function dealFavorite(
  rid: number,
  addMediaIds: number[],
  delMediaIds: number[],
): Promise<void> {
  return invoke('deal_favorite', { rid, addMediaIds, delMediaIds })
}

export async function removeFavoriteVideos(
  mediaId: number,
  resources: number[],
): Promise<void> {
  return invoke('remove_favorite_videos', { mediaId, resources })
}

export async function reportFavoriteError(err: unknown): Promise<void> {
  const message = await interceptInvokeError(store, err)
  if (message) {
    toast.error(i18n.t(mapBackendError(message) ?? 'favorite.failed'))
  }
}
