import { store, type RootState } from '@/app/store'
import type { HistoryEntry } from '@/features/history/model/historySlice'
import { addEntry } from '@/features/history/model/historySlice'
import { setSettings } from '@/features/settings/settingsSlice'
import type { SettingsPatch } from '@/features/settings/type'
import { extractContentId } from '@/features/video/lib/utils'
import {
  closeAllAccordions,
  setResolvedQuality,
  setResolvedSubtitle,
} from '@/features/video/model/inputSlice'
import type {
  QualityResolvedPayload,
  SubtitleResolvedPayload,
} from '@/features/video/types'
import i18n from '@/i18n'
import { notifyInBackground } from '@/shared/lib/osNotification'
import type { Progress } from '@/shared/progress'
import {
  clearProgressByDownloadId,
  setProgress,
  setRetrying,
} from '@/shared/progress/progressSlice'
import { updateQueueItem, updateQueueStatus } from '@/shared/queue/queueSlice'
import { toast } from '@/shared/ui/toast'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { createContext, useEffect, type FC, type ReactNode } from 'react'

interface DownloadCancelledPayload {
  downloadId: string
}

/**
 * Payload for the `download-retrying` event.
 *
 * Emitted by `retry_download` in the Rust backend when a retry attempt
 * starts (isRetrying: true) or completes (isRetrying: false). Drives the
 * `setRetrying` Redux action to hide transfer rate display during retries.
 */
interface DownloadRetryingPayload {
  /** Unique identifier for this download operation */
  downloadId: string
  /** Stage identifier ("audio" or "video"). When undefined, applies to all stages */
  stage?: string
  /** Whether the download is currently retrying */
  isRetrying: boolean
}

/**
 * Payload for the `download-subtitle-warning` event.
 *
 * Emitted by the backend when one or more subtitle downloads fail after
 * all retry attempts. Contains the display names of the languages that
 * could not be downloaded, used to show a warning toast to the user.
 */
interface SubtitleWarningPayload {
  /** Display names of subtitle languages that failed to download (e.g., "日本語", "Español") */
  failedLanguages: string[]
}

/**
 * Resolves whether a resolved-event downloadId belongs to the video
 * currently displayed on /search (issue #691 pollution guard).
 *
 * `download-quality-resolved` / `download-subtitle-resolved` write into
 * `state.input.partInputs` keyed by PAGE only, but with the serial queue
 * several videos can be in flight at once — without this guard, a
 * background download's event would overwrite the visible video's card
 * data (resolved quality badges, subtitle summary) by page collision.
 * The check mirrors the videoId derivation in VideoInfoContext.download():
 * URL bvid for videos, `av{aid}` for bangumi.
 */
function isDisplayedVideoDownload(
  state: RootState,
  downloadId: string,
): boolean {
  const contentId = extractContentId(state.input.url)
  if (!contentId) return false
  const videoId =
    contentId.type === 'video'
      ? contentId.id
      : `av${state.video.parts[0]?.aid ?? ''}`
  if (!videoId) return false
  return downloadId.startsWith(`${videoId}-`)
}

/**
 * React Context for managing Tauri event listeners.
 *
 * This context enables automatic setup of event listeners for progress
 * events emitted from the Rust backend.
 */
const ListenerContext = createContext<boolean>(false)

/**
 * Provider component for Tauri event listeners.
 *
 * Sets up listeners for events emitted from the Tauri Rust backend:
 * - `progress` - Download progress updates dispatched to Redux state,
 *   with a one-time toast notification for the AAC merge fallback
 * - `history:entry_added` - New history entries dispatched to Redux state
 * - `download_cancelled` - Clears queue items and progress, shows info toast
 * - `download-quality-resolved` - Updates resolved video/audio quality in state
 * - `download-subtitle-resolved` - Updates resolved subtitle mode and labels in state
 * - `download-subtitle-warning` - Shows a warning toast when subtitle downloads fail
 *
 * All listeners are automatically cleaned up when the component unmounts.
 *
 * @param props - Component props
 * @param props.children - Child components to be wrapped by this provider
 *
 * @example
 * ```tsx
 * <ListenerProvider>
 *   <App />
 * </ListenerProvider>
 * ```
 */
export const ListenerProvider: FC<{ children: ReactNode }> = ({ children }) => {
  useEffect(() => {
    let unlistenProgress: UnlistenFn | undefined
    let unlistenHistory: UnlistenFn | undefined
    let unlistenCancelled: UnlistenFn | undefined
    let unlistenQualityResolved: UnlistenFn | undefined
    let unlistenSubtitleResolved: UnlistenFn | undefined
    let unlistenSubtitleWarning: UnlistenFn | undefined
    let unlistenDanmakuWarning: UnlistenFn | undefined
    let unlistenRetrying: UnlistenFn | undefined
    let unlistenSettings: UnlistenFn | undefined

    const setupListeners = async (): Promise<void> => {
      // Setup progress event listener
      unlistenProgress = await listen('progress', (event) => {
        const payload = event.payload as Progress
        const { stage, downloadId } = payload

        // Why: `set_stage("merge-fallback")` persists the stage in the
        //   backend progress state, so the 500ms progress ticker re-emits
        //   stage="merge-fallback" for the whole AAC re-encode (issue #586).
        //   Detect the *first* occurrence by checking the store before this
        //   dispatch creates the `${downloadId}:merge-fallback` entry —
        //   entry presence means the toast already fired.
        // Note: the `${downloadId}:${stage}` id format comes from
        //   computeInternalId in src/shared/progress/progressSlice.ts and is
        //   duplicated here as a literal — changing it there silently breaks
        //   this dedupe and the toast spam returns. No other stage maps to
        //   this id ('complete' reuses `${downloadId}:merge`), so the entry
        //   survives until clearProgress/clearProgressByDownloadId.
        const isFirstMergeFallback =
          stage === 'merge-fallback' &&
          !store
            .getState()
            .progress.some(
              (p) => p.internalId === `${downloadId}:merge-fallback`,
            )

        store.dispatch(setProgress(payload))

        // Update queue status based on progress stage
        const isDownloadStage =
          stage && ['audio', 'video', 'merge', 'subtitle'].includes(stage)
        if (stage === 'complete') {
          // Mark as done - keep in queue so completion actions remain visible
          store.dispatch(updateQueueStatus({ downloadId, status: 'done' }))
        } else if (isDownloadStage) {
          // Mark as running when download stages start
          store.dispatch(updateQueueStatus({ downloadId, status: 'running' }))
        }

        // Why: the backend sets the `merge-fallback` stage (Emits::set_stage
        //   in merge_avs, src-tauri/src/handlers/ffmpeg.rs) only when the
        //   fast/lossless `-c:a copy` path fails and it falls back to AAC
        //   re-encoding. Surfacing it as a toast keeps the user informed that
        //   this merge will run slower than the usual stream-copy fast path
        //   (Issue #492). One toast per download is enough — the entry
        //   persists until cancel/clear, so a retry that falls back again
        //   stays silent intentionally.
        // Note: keep this stage string in sync with the Rust emitter if it
        //   is renamed.
        if (isFirstMergeFallback) {
          toast.info(i18n.t('video.audio_merge_fallback'), {
            duration: 6000,
          })
        }
      })

      // Setup history entry added event listener
      unlistenHistory = await listen('history:entry_added', (event) => {
        const entry = event.payload as HistoryEntry
        store.dispatch(addEntry(entry))
      })

      // Setup download cancelled event listener
      // Parallel slots fire one event per RUNNING part, so a cancel-all
      // burst would stack N identical toasts. Coalesce identical
      // notifications arriving within this window into one; state updates
      // still run per downloadId. Manual per-row cancels (>window apart)
      // keep their individual feedback.
      const CANCEL_TOAST_COALESCE_MS = 300
      let lastCancelToastAt = 0
      unlistenCancelled = await listen<DownloadCancelledPayload>(
        'download_cancelled',
        (event) => {
          const { downloadId } = event.payload
          // Don't wipe a finished download if the cancel arrived just after
          // completion (race with download_video's remove). done/error are
          // kept so their queue state (used by re-download checks) survives.
          const item = store
            .getState()
            .queue.find((q) => q.downloadId === downloadId)
          if (item && (item.status === 'done' || item.status === 'error')) {
            return
          }
          // @why: Keep the row as 'cancelled' instead of removing it. Silently
          //   deleting the item hides which part the user cancelled, leaving the
          //   status dialog and part card unclear about what was cancelled. The
          //   cancelled row stays visible with a strikethrough.
          store.dispatch(updateQueueStatus({ downloadId, status: 'cancelled' }))
          // Clear progress entries for this download
          store.dispatch(clearProgressByDownloadId(downloadId))
          // Show toast notification, coalesced within the window above.
          const now = Date.now()
          if (now - lastCancelToastAt > CANCEL_TOAST_COALESCE_MS) {
            lastCancelToastAt = now
            toast.info(i18n.t('video.download_cancelled'))
          }
        },
      )

      // Setup quality resolved event listener
      unlistenQualityResolved = await listen<QualityResolvedPayload>(
        'download-quality-resolved',
        (event) => {
          // ALWAYS record the resolved quality onto the queue item — it is
          // keyed by downloadId, so background downloads are safe and the
          // /downloads rows can badge the actually-used quality.
          store.dispatch(
            updateQueueItem({
              downloadId: event.payload.downloadId,
              resolvedVideoQuality: event.payload.videoQuality,
              resolvedAudioQuality: event.payload.audioQuality,
            }),
          )
          // Guard: only the displayed video's events may touch state.input
          // (see isDisplayedVideoDownload). Background queue downloads
          // resolve too; their page-keyed payloads would corrupt the
          // visible video's cards.
          if (
            !isDisplayedVideoDownload(
              store.getState(),
              event.payload.downloadId,
            )
          ) {
            return
          }
          store.dispatch(setResolvedQuality(event.payload))
          store.dispatch(closeAllAccordions())
        },
      )

      // Setup subtitle resolved event listener
      unlistenSubtitleResolved = await listen<SubtitleResolvedPayload>(
        'download-subtitle-resolved',
        (event) => {
          if (
            !isDisplayedVideoDownload(
              store.getState(),
              event.payload.downloadId,
            )
          ) {
            return
          }
          const {
            page,
            subtitleMode,
            subtitleLanguageLabels,
            danmakuBurnedIn,
          } = event.payload
          store.dispatch(
            setResolvedSubtitle({
              page,
              subtitleMode,
              subtitleLanguageLabels,
              danmakuBurnedIn,
            }),
          )
        },
      )

      // Setup subtitle warning event listener
      unlistenSubtitleWarning = await listen<SubtitleWarningPayload>(
        'download-subtitle-warning',
        (event) => {
          const { failedLanguages } = event.payload
          const langList = failedLanguages.join('・')
          const title = i18n.t('video.subtitle_download_failed', {
            languages: langList,
          })
          toast.warning(title, { duration: 6000 })
          void notifyInBackground(
            store.getState().settings.notifyOnError ?? true,
            title,
          )
        },
      )

      unlistenDanmakuWarning = await listen<{ downloadId: string }>(
        'download-danmaku-warning',
        () => {
          const title = i18n.t('video.danmaku_burn_failed')
          toast.warning(title, { duration: 6000 })
          void notifyInBackground(
            store.getState().settings.notifyOnError ?? true,
            title,
          )
        },
      )

      // Setup download retrying event listener
      // Updates isRetrying flag on matching progress entries to hide
      // transfer rate display during CDN rotation / full retry.
      unlistenRetrying = await listen<DownloadRetryingPayload>(
        'download-retrying',
        (event) => {
          store.dispatch(setRetrying(event.payload))
        },
      )

      unlistenSettings = await listen<SettingsPatch>(
        'settings_updated',
        (event) => {
          // Why: the app's own thunks (e.g. useSettings.updateSettings)
          // dispatch setSettings before invoking patch_settings, so the echoed
          // patch already matches state; skipping the no-op dispatch avoids a
          // new settings object and re-rendering every subscriber.
          const patch = event.payload
          const current = store.getState().settings as unknown as Record<
            string,
            unknown
          >
          if (
            Object.entries(patch).some(([key, value]) => current[key] !== value)
          ) {
            store.dispatch(setSettings(patch))
          }
        },
      )
    }

    setupListeners()

    return () => {
      unlistenProgress?.()
      unlistenHistory?.()
      unlistenCancelled?.()
      unlistenQualityResolved?.()
      unlistenSubtitleResolved?.()
      unlistenSubtitleWarning?.()
      unlistenDanmakuWarning?.()
      unlistenRetrying?.()
      unlistenSettings?.()
    }
  }, [])
  return (
    <ListenerContext.Provider value={true}>{children}</ListenerContext.Provider>
  )
}
