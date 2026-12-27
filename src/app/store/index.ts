import favoriteReducer from '@/features/favorite/model/favoriteSlice'
import historyReducer from '@/features/history/model/historySlice'
import initReducer from '@/features/init/model/initSlice'
import loginReducer from '@/features/login/model/loginSlice'
import { playlistApi } from '@/features/playlist/api/playlistApi'
import playlistReducer from '@/features/playlist/model/playlistSlice'
import { popularFeedReducer } from '@/features/popular'
import devReducer from '@/features/settings/devSlice'
import settingReducer from '@/features/settings/settingsSlice'
import { sidebarReducer } from '@/features/sidebar'
import updaterReducer from '@/features/updater/model/updaterSlice'
import userReducer from '@/features/user/userSlice'
import videoSearchReducer from '@/features/video-search/model/videoSearchSlice'
import { videoApi } from '@/features/video/api/videoApi'
import inputReducer from '@/features/video/model/inputSlice'
import videoReducer from '@/features/video/model/videoSlice'
import watchHistoryReducer from '@/features/watch-history/model/watchHistorySlice'
import progressReducer from '@/shared/progress/progressSlice'
import queueReducer from '@/shared/queue/queueSlice'
import { configureStore } from '@reduxjs/toolkit'
import {
  useSelector as rawUseSelector,
  useDispatch,
  type TypedUseSelectorHook,
} from 'react-redux'

/**
 * Configured Redux store with all application reducers.
 *
 * Combines feature slices (video, history, settings, etc.) and shared
 * utilities (progress, queue) into a single state tree.
 * DevTools enabled in non-production environments.
 */
export const store = configureStore({
  reducer: {
    dev: devReducer,
    favorite: favoriteReducer,
    history: historyReducer,
    init: initReducer,
    input: inputReducer,
    login: loginReducer,
    playlist: playlistReducer,
    popularFeed: popularFeedReducer,
    progress: progressReducer,
    queue: queueReducer,
    settings: settingReducer,
    sidebar: sidebarReducer,
    updater: updaterReducer,
    user: userReducer,
    video: videoReducer,
    watchHistory: watchHistoryReducer,
    videoSearch: videoSearchReducer,
    [playlistApi.reducerPath]: playlistApi.reducer,
    [videoApi.reducerPath]: videoApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(videoApi.middleware, playlistApi.middleware),
  devTools: process.env.NODE_ENV !== 'production',
})

/** Type representing the entire Redux state tree. */
export type RootState = ReturnType<typeof store.getState>

/** Type representing the Redux dispatch function with typed actions. */
export type AppDispatch = typeof store.dispatch

/** Typed hook to dispatch actions with proper type inference. */
export const useAppDispatch: () => AppDispatch = useDispatch

/** Typed hook to select from the Redux store with proper type inference. */
export const useSelector: TypedUseSelectorHook<RootState> = rawUseSelector
