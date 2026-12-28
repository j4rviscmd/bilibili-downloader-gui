/**
 * Favorite Redux slice.
 *
 * Manages state for Bilibili favorite folders and videos.
 */

import { createSlice } from '@reduxjs/toolkit'
import type { FavoriteFolder, FavoriteVideo } from '../types'

export type FavoriteState = {
  folders: FavoriteFolder[]
  selectedFolderId: number | null
  videos: FavoriteVideo[]
  hasMore: boolean
  totalCount: number
  currentPage: number
  loading: boolean
  foldersLoading: boolean
  error: string | null
}

const initialState: FavoriteState = {
  folders: [],
  selectedFolderId: null,
  videos: [],
  hasMore: false,
  totalCount: 0,
  currentPage: 1,
  loading: false,
  foldersLoading: false,
  error: null,
}

export const favoriteSlice = createSlice({
  name: 'favorite',
  initialState,
  reducers: {
    setFolders: (state, action) => {
      state.folders = action.payload
      state.foldersLoading = false
    },
    setFoldersLoading: (state, action) => {
      state.foldersLoading = action.payload
    },
    setSelectedFolder: (state, action) => {
      state.selectedFolderId = action.payload
      state.videos = []
      state.currentPage = 1
      state.hasMore = false
      state.loading = true
    },
    setVideos: (state, action) => {
      state.videos = action.payload.videos
      state.hasMore = action.payload.hasMore
      state.totalCount = action.payload.totalCount
      state.currentPage = 1
      state.loading = false
    },
    appendVideos: (state, action) => {
      state.videos = [...state.videos, ...action.payload.videos]
      state.hasMore = action.payload.hasMore
      state.currentPage += 1
      state.loading = false
    },
    setCurrentPage: (state, action) => {
      state.currentPage = action.payload
    },
    setLoading: (state, action) => {
      state.loading = action.payload
    },
    setError: (state, action) => {
      state.error = action.payload
      state.loading = false
      state.foldersLoading = false
    },
    invalidateFolders: (state) => {
      state.folders = []
    },
    removeVideos: (state, action) => {
      const { ids, folderId } = action.payload
      // The folder's server count drops regardless of which folder is shown
      const folder = state.folders.find((f) => f.id === folderId)
      if (folder) {
        folder.mediaCount = Math.max(0, folder.mediaCount - ids.length)
      }
      // Rows and total only belong to the removal when its source folder is
      // still the one displayed
      if (state.selectedFolderId !== folderId) return
      const before = state.videos.length
      state.videos = state.videos.filter((v) => !ids.includes(v.id))
      const removedCount = before - state.videos.length
      state.totalCount = Math.max(0, state.totalCount - removedCount)
    },
    reset: () => initialState,
  },
})

export const {
  setFolders,
  setFoldersLoading,
  setSelectedFolder,
  setVideos,
  appendVideos,
  setCurrentPage,
  setLoading,
  setError,
  invalidateFolders,
  removeVideos,
  reset,
} = favoriteSlice.actions

export default favoriteSlice.reducer
