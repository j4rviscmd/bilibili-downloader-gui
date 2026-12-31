/**
 * Public API for the video feature.
 *
 * Handles Bilibili video information fetching, download orchestration,
 * quality selection, and multi-part video management. Includes form
 * validation and filename normalization.
 * @module features/video
 */

// API functions
export { expandShortUrl } from './api/expandShortUrl'
export { fetchSubtitlesForPart, fetchVideoInfo } from './api/fetchVideoInfo'
export { resolveQueueTarget } from './api/resolveQueueTarget'
export {
  useFetchVideoInfoQuery,
  useLazyFetchVideoInfoQuery,
  videoApi,
} from './api/videoApi'

// Context
export { VideoInfoProvider, useVideoInfo } from './context/VideoInfoContext'
export type { VideoInfoContextValue } from './context/VideoInfoContext'

// Redux slices and actions
export {
  clearPendingDownload,
  deselectAll,
  inputSlice,
  resetVideoView,
  selectAll,
  selectHasSelectedParts,
  setInput,
  setPendingDownload,
  updatePartSelected,
} from './model/inputSlice'
export { resetVideo, setVideo, videoSlice } from './model/videoSlice'

// UI
export { HARD_DEFAULT_LANS_UI, QUALITY_AUTO } from './lib/batchSettings'
export {
  AudioQualityTargetSelect,
  DanmakuTargetSelect,
  OutputDirPicker,
  SubtitleTargetSelect,
  VideoQualityTargetSelect,
} from './ui/BatchSettingControls'
export {
  BatchSelectAllButton,
  BatchSettingsShell,
} from './ui/BatchSettingsShell'
export { DownloadCtaButton } from './ui/DownloadCtaButton'
export { DownloadDockShell } from './ui/DownloadDockShell'

// Selectors
export {
  selectAllPartValid,
  selectDuplicateIndices,
  selectIsForm1Valid,
  selectParentProgress,
} from './model/selectors'

// Form schemas and utilities
export { createConcurrencyLimiter } from './lib/concurrency'
export {
  buildVideoFormSchema1,
  buildVideoFormSchema2,
  formSchema1,
} from './lib/formSchema'
export { extractContentId, normalizeFilename } from './lib/utils'

// Constants
export {
  AUDIO_QUALITIES_MAP,
  AUDIO_QUALITIES_ORDER,
  VIDEO_QUALITIES_MAP,
  VIDEO_QUALITIES_ORDER,
} from './lib/constants'

// Types
export type { Input, PendingDownload, Video, VideoCollection } from './types'
