import { IconButton } from '@/components/animate-ui/components/buttons/icon'
import { CircleX } from '@/components/animate-ui/icons/circle-x'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/animate-ui/radix/tooltip'
import { logger } from '@/shared/lib/logger'
import { mapBackendError } from '@/shared/lib/mapBackendError'
import type { Progress } from '@/shared/ui/Progress'
import { Button } from '@/shared/ui/button'
import { invoke } from '@tauri-apps/api/core'
import {
  Captions,
  CheckCircle2,
  Clapperboard,
  FilePlay,
  FolderOpen,
  Merge,
  MessageSquare,
  Volume2,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Mosaic } from 'react-loading-indicators'

/**
 * Full per-part status view model this component renders: queue fields
 * plus the progress entries. The search-page card consumes a queue-only
 * subset (see usePartDownloadStatus); /downloads rows assemble this shape
 * from their row model.
 */
export type PartDownloadStatus = {
  /** Download ID */
  downloadId: string | undefined
  /** Current status */
  status:
    | 'pending'
    | 'running'
    | 'cancelling'
    | 'cancelled'
    | 'done'
    | 'error'
    | undefined
  /** Error message if status is 'error' */
  errorMessage: string | undefined
  /** Output file path (available after download completes) */
  outputPath: string | undefined
  /** Filename */
  filename: string | undefined
  /** All progress entries for this download */
  progressEntries: Progress[]
  /** Whether download is complete (progress 'complete' stage) */
  isComplete: boolean
  /** Whether download is currently running */
  isDownloading: boolean
  /** Whether download is pending */
  isPending: boolean
  /** Whether download has an error */
  hasError: boolean
  /** Whether download is being cancelled */
  isCancelling: boolean
  /** Whether download was cancelled */
  isCancelled: boolean
}

// @why: 28px matches the tallest in-row control (h-7 buttons / size-7 icon
//   buttons) so every state renders at the same height, keeping the block
//   from jumping when the stage moves between pending/downloading/complete.
const MIN_HEIGHT = 'min-h-[28px]'

/**
 * Formats transfer rate in human-readable units.
 * Converts kilobytes per second to KB/s or MB/s depending on size.
 */
function formatTransferRate(kb: number): string {
  if (kb < 1000) {
    return `${kb.toFixed(0)}KB/s`
  }
  return `${(kb / 1024).toFixed(1)}MB/s`
}

/**
 * Formats a megabyte value, trimming the decimal when it is .0.
 * Example: 123.0 → 123, 123.4 → 123.4
 *
 * NOTE: input is already rounded to 1 decimal place by the backend
 * (round_to(..., 1)); this only controls display of the trailing .0.
 */
function formatMb(mb: number): string {
  const formatted = mb.toFixed(1)
  return formatted.endsWith('.0') ? formatted.slice(0, -2) : formatted
}

// Why: KB below 1 MiB — subtitle payloads are KB-scale, and MB rounded to
// 0.1 would render them as 0mb (issue #989).
function formatStageSizes(downloadedBytes: number, totalBytes: number): string {
  const scale = totalBytes >= 1_048_576 ? 1_048_576 : 1024
  const unit = scale === 1_048_576 ? 'mb' : 'kb'
  const downloaded = formatMb(Math.round((downloadedBytes / scale) * 10) / 10)
  const total = formatMb(Math.round((totalBytes / scale) * 10) / 10)
  return `${downloaded}${unit}/${total}${unit}`
}

type StageProgressProps = {
  icon: ReactNode
  labelKey: string
  progressEntries: Progress[]
  stageName: string
  t: (key: string) => string
  waitingLabel?: string
  /**
   * Show an indeterminate indicator next to the icon while the part is
   * downloading but THIS stage has not emitted its first progress event
   * yet. Covers the per-stage lag (stream fetch / speed-check window)
   * between the invoke-time 'running' flip (downloadVideo.ts) and each
   * stage's first event — otherwise the column shows only a bare icon
   * and reads as stuck. The meaningful signal is per-stage entry absence.
   */
  startingIndicator?: boolean
  sizesFromBytes?: boolean
}

/**
 * Tooltip wrapper for stage icons.
 * Displays a lucide icon with a hover tooltip showing the stage label.
 */
function StageIcon({
  icon,
  label,
  fontWeight,
}: {
  icon: ReactNode
  label: string
  fontWeight?: 'medium'
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={`cursor-help ${fontWeight === 'medium' ? 'font-medium' : ''}`}
          aria-label={label}
        >
          {icon}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" arrow>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * Renders progress display for a single download stage.
 * Shows either waiting state (icon only) or active progress (icon + percentage + speed + file size).
 */
function StageProgress({
  icon,
  labelKey,
  progressEntries,
  stageName,
  t,
  waitingLabel,
  startingIndicator = false,
  sizesFromBytes = false,
}: StageProgressProps) {
  const progress = progressEntries.find((p) => p.stage === stageName)
  const stageLabel = t(labelKey)

  if (!progress) {
    return (
      <div
        className={`flex ${MIN_HEIGHT} items-center gap-1`}
        aria-label={`${stageLabel}: ${waitingLabel ?? t('video.stage_waiting')}`}
      >
        <StageIcon icon={icon} label={stageLabel} />
        {/* Mosaic indicator (react-loading-indicators), centered in the
            column's remaining width so the "preparing" state reads as a
            whole-column state, not a left-aligned value.
            @constraint: the indicator is sized in em (5em grid), so the
            2.4px font-size yields a ~12px indicator — safely under the
            28px MIN_HEIGHT, so this state never grows the row/area height.
            color="currentColor" + the wrapper's text-primary theme the
            cubes (single-color mono, matching the app's progress bars)
            instead of the library's hard-coded limegreen. */}
        {startingIndicator && (
          <span
            className="text-primary flex flex-1 justify-center"
            aria-hidden="true"
          >
            <Mosaic color="currentColor" style={{ fontSize: '2.4px' }} />
          </span>
        )}
      </div>
    )
  }

  // Why: each numeric span is pinned to a min-width and rendered with
  // tabular-nums so digit transitions during a download (9% → 10% → 99%,
  // 1.2MB/s → 99.9MB/s, 9.9mb → 123.4mb) don't shift the surrounding text
  // column.
  const sizes = sizesFromBytes
    ? progress.filesizeBytes != null &&
      formatStageSizes(progress.downloadedBytes ?? 0, progress.filesizeBytes)
    : progress.filesize != null && (
        <>
          <span className="inline-block min-w-[4.5ch] text-right">
            {formatMb(progress.downloaded ?? 0)}
          </span>
          mb/
          <span className="inline-block min-w-[4.5ch] text-right">
            {formatMb(progress.filesize)}
          </span>
          mb
        </>
      )

  return (
    <div className={`flex ${MIN_HEIGHT} items-center gap-1`}>
      <StageIcon icon={icon} label={stageLabel} fontWeight="medium" />
      <span className="tabular-nums">
        <span className="inline-block min-w-[3ch] text-right">
          {progress.percentage.toFixed(0)}
        </span>
        %
      </span>
      <span className="hidden min-w-[7ch] text-right tabular-nums @min-[7.5rem]:inline-block">
        {formatTransferRate(progress.transferRate || 0)}
      </span>
      {sizes && (
        <span className="hidden tabular-nums @min-[13.5rem]:inline-block">
          {sizes}
        </span>
      )}
    </div>
  )
}

type MergeStageProgressProps = {
  progressEntries: Progress[]
  t: (key: string) => string
}

/**
 * Renders progress display for the merge stage.
 * Has special conditional logic based on audio/video completion.
 */
function MergeStageProgress({ progressEntries, t }: MergeStageProgressProps) {
  // Why merge-fallback first: when the lossless copy path fails the backend
  // switches stage and resets bytes, leaving the old 'merge' entry stale
  // near 0% — the ticking 'merge-fallback' entry is the live one.
  const mergeProgress =
    progressEntries.find((p) => p.stage === 'merge-fallback') ??
    progressEntries.find((p) => p.stage === 'merge')
  const audioProgress = progressEntries.find((p) => p.stage === 'audio')
  const videoProgress = progressEntries.find((p) => p.stage === 'video')
  const mergeLabel = t('video.stage_merge')
  // Note: 7.5rem is the per-column breakpoint at which StageProgress drops
  //   the transfer rate (PR #1004); the merge label is already shown in the
  //   icon tooltip, so it degrades at the same threshold now that the row
  //   can hold up to five columns.
  const hiddenMergeLabel = (
    <span className="font-medium @max-[7.5rem]:hidden"> {mergeLabel}</span>
  )

  if (mergeProgress) {
    return (
      <div
        className={`flex ${MIN_HEIGHT} items-center gap-1`}
        aria-label={`${mergeLabel}: ${mergeProgress.percentage.toFixed(0)}%`}
      >
        <StageIcon
          icon={<Merge className="size-4" />}
          label={mergeLabel}
          fontWeight="medium"
        />
        {hiddenMergeLabel}
        <span>{mergeProgress.percentage.toFixed(0)}%</span>
      </div>
    )
  }

  const audioComplete = (audioProgress?.percentage ?? 0) >= 100
  const videoComplete = (videoProgress?.percentage ?? 0) >= 100

  if (audioComplete && videoComplete) {
    return (
      <div
        className={`flex ${MIN_HEIGHT} items-center gap-1`}
        aria-label={`${mergeLabel}: ${t('video.stage_merging')}`}
      >
        <StageIcon
          icon={<Merge className="size-4" />}
          label={mergeLabel}
          fontWeight="medium"
        />
        {hiddenMergeLabel}
        <span>{t('video.stage_merging')}</span>
      </div>
    )
  }

  if (audioProgress || videoProgress) {
    return (
      <div
        className={`flex ${MIN_HEIGHT} items-center gap-1`}
        aria-label={`${mergeLabel}: ${t('video.stage_waiting')}`}
      >
        <StageIcon icon={<Merge className="size-4" />} label={mergeLabel} />
        <span className="font-medium @max-[7.5rem]:hidden">{mergeLabel}: </span>
        <span>{t('video.stage_waiting')}</span>
      </div>
    )
  }

  return null
}

type Props = {
  status: PartDownloadStatus
  isWaitingForTurn?: boolean
  onCancel?: () => void
  /** True if audio is embedded (durl format), so only video stage is shown */
  hasEmbeddedAudio?: boolean
  /**
   * Render without the block's own surface (bg/rounded/padding/margin).
   * Used inside PartCompactCard, where the surrounding active-part
   * highlight already provides the surface — drawing a second
   * slightly-different background on top made the detail read as a
   * floating foreign box instead of part of the same area.
   */
  flat?: boolean
  /**
   * Suppress the pure status-label rows (pending / cancelling /
   * cancelled). The /downloads part row already carries a status badge —
   * rendering the same label twice read as duplicated UI. The error row
   * (carries the message) and the complete row (carries the open/reveal
   * buttons) always stay.
   */
  suppressStatusLabels?: boolean
}

/**
 * Component displaying download progress for a video part.
 * Displays: Pending, Running, Complete, Error, Cancelling, or Cancelled states.
 */
export function PartDownloadProgress({
  status,
  isWaitingForTurn = false,
  onCancel,
  hasEmbeddedAudio = false,
  flat = false,
  suppressStatusLabels = false,
}: Props) {
  const { t } = useTranslation()
  const {
    isPending,
    isDownloading,
    isComplete,
    hasError,
    errorMessage,
    outputPath,
    progressEntries,
    isCancelling,
    isCancelled,
  } = status

  // Fade out audio/merge stages when hasEmbeddedAudio switches false → true.
  // isFadingOut: opacity-0 transition is running (300ms)
  // isAudioHidden: transition complete, element removed from layout
  const [isFadingOut, setIsFadingOut] = useState(false)
  const [isAudioHidden, setIsAudioHidden] = useState(hasEmbeddedAudio)
  const prevHasEmbeddedAudioRef = useRef(hasEmbeddedAudio)
  useEffect(() => {
    const prev = prevHasEmbeddedAudioRef.current
    prevHasEmbeddedAudioRef.current = hasEmbeddedAudio
    if (!prev && hasEmbeddedAudio) {
      setIsFadingOut(true)
      const timer = setTimeout(() => {
        setIsFadingOut(false)
        setIsAudioHidden(true)
      }, 300)
      return () => clearTimeout(timer)
    }
    if (prev && !hasEmbeddedAudio) {
      setIsAudioHidden(false)
    }
  }, [hasEmbeddedAudio])

  // Why merge-fallback counts: it is the same ffmpeg merge stage (AAC
  // re-encode fallback), so the mid-merge cancel race applies equally.
  const isInMergeStage = progressEntries.some(
    (p) =>
      (p.stage === 'merge' || p.stage === 'merge-fallback') && !p.isComplete,
  )

  // @why: Between download start and each stage's first progress event there
  //   is a fetch/speed-check window with no byte data for that column. Show
  //   the starting indicator on audio/video icons during the whole download
  //   phase whenever the individual stage has no entry — once its event
  //   arrives the column shows real numbers. (Merge keeps its waiting label:
  //   it is genuinely minutes away while audio/video run.)
  const startingIndicator = isDownloading

  const subtitleStage = progressEntries.some((p) => p.stage === 'subtitle') && (
    <StageProgress
      icon={<Captions className="size-4" />}
      labelKey="video.stage_subtitle"
      progressEntries={progressEntries}
      stageName="subtitle"
      t={t}
      sizesFromBytes
    />
  )

  // Why: sizesFromBytes — danmaku XML is a KB-scale payload, and the MB
  //   display would round it to 0mb (issue #989).
  const danmakuStage = progressEntries.some((p) => p.stage === 'danmaku') && (
    <StageProgress
      icon={<MessageSquare className="size-4" />}
      labelKey="video.stage_danmaku"
      progressEntries={progressEntries}
      stageName="danmaku"
      t={t}
      sizesFromBytes
    />
  )

  const mergeStage = (
    <MergeStageProgress progressEntries={progressEntries} t={t} />
  )

  // Why: merge-stage cancellation is disabled because killing ffmpeg mid-merge
  // races with the final write and produces a contradictory (cancelled-but-
  // complete) display. Sibling guards: PartCompactCard only offers row-level
  // cancel while pending; cancel-all is blocked by OverallSummary.isMerging.
  const canCancel = (isPending || isDownloading) && !isInMergeStage && onCancel

  const handleOpenFile = useCallback(async () => {
    if (!outputPath) return
    await invoke('open_file', { path: outputPath }).catch((e) => {
      logger.error('Failed to open file', e)
    })
  }, [outputPath])

  const handleRevealInFolder = useCallback(async () => {
    if (!outputPath) return
    await invoke('reveal_in_folder', { path: outputPath }).catch((e) => {
      logger.error('Failed to reveal in folder', e)
    })
  }, [outputPath])

  if (
    !isPending &&
    !isDownloading &&
    !isComplete &&
    !hasError &&
    !isWaitingForTurn
  ) {
    return null
  }

  // Why: prefer the translated message for known backend codes; otherwise show
  // the raw error string. When no error is recorded, use the generic label.
  const mappedErrorKey = errorMessage ? mapBackendError(errorMessage) : null
  const errorText = mappedErrorKey
    ? t(mappedErrorKey)
    : (errorMessage ?? t('video.download_failed_part'))

  return (
    <div
      className={
        flat ? 'space-y-2' : 'bg-muted/50 mt-2 space-y-2 rounded-md p-1.5'
      }
    >
      {isComplete && (
        <div
          // E2E hook: this block outlives the compact-row session UI, making
          // it the durable terminal signal for completed parts.
          data-testid="part-download-complete"
          className={`flex ${MIN_HEIGHT} items-center justify-between`}
        >
          <div className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="h-5 w-5 text-green-500" />
            <span className="text-muted-foreground">
              {t('video.download_complete')}
            </span>
          </div>
          {/* Icon-only ghost buttons inline (height saving): the labeled
              outline buttons made every finished row read taller than the
              label alone. Tooltips carry the action names. */}
          <div className="flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <IconButton
                  variant="ghost"
                  size="xs"
                  onClick={handleOpenFile}
                  aria-label={t('video.open_file')}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <FilePlay className="size-3.5" />
                </IconButton>
              </TooltipTrigger>
              <TooltipContent side="top" arrow>
                {t('video.open_file')}
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <IconButton
                  variant="ghost"
                  size="xs"
                  onClick={handleRevealInFolder}
                  aria-label={t('video.open_folder')}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <FolderOpen className="size-3.5" />
                </IconButton>
              </TooltipTrigger>
              <TooltipContent side="top" arrow>
                {t('video.open_folder')}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      )}

      {hasError && (
        <div className={`flex ${MIN_HEIGHT} items-center`}>
          <div className="text-destructive flex items-center gap-2 text-sm">
            <span className="select-text">{errorText}</span>
          </div>
        </div>
      )}

      {isDownloading && (
        <div
          className={`text-muted-foreground ${MIN_HEIGHT} flex items-center gap-x-3 text-xs`}
        >
          {/* Audio/merge stages: visible when !hasEmbeddedAudio, fade out on
              transition. isAudioHidden removes from layout after animation. */}
          <div
            className={`grid flex-1 grid-cols-5 gap-x-3 transition-opacity duration-300 ${
              isAudioHidden ? 'hidden' : ''
            } ${isFadingOut ? 'opacity-0' : 'opacity-100'}`}
          >
            <div className="@container">
              <StageProgress
                icon={<Volume2 className="size-4" />}
                labelKey="video.stage_audio"
                progressEntries={progressEntries}
                stageName="audio"
                t={t}
                startingIndicator={startingIndicator}
              />
            </div>
            <div className="@container">
              <StageProgress
                icon={<Clapperboard className="size-4" />}
                labelKey="video.stage_video"
                progressEntries={progressEntries}
                stageName="video"
                t={t}
                startingIndicator={startingIndicator}
              />
            </div>
            {!hasEmbeddedAudio && subtitleStage && (
              <div className="@container">{subtitleStage}</div>
            )}
            {!hasEmbeddedAudio && danmakuStage && (
              <div className="@container">{danmakuStage}</div>
            )}
            <div className="@container">{mergeStage}</div>
          </div>
          {/* Video-only stage: visible when hasEmbeddedAudio and not fading */}
          {hasEmbeddedAudio && !isFadingOut && (
            <div className="grid flex-1 grid-cols-5 gap-x-3">
              <div className="@container">
                <StageProgress
                  icon={<Clapperboard className="size-4" />}
                  labelKey="video.stage_video"
                  progressEntries={progressEntries}
                  stageName="video"
                  t={t}
                  startingIndicator={startingIndicator}
                />
              </div>
              {subtitleStage && (
                <div className="@container">{subtitleStage}</div>
              )}
              {danmakuStage && <div className="@container">{danmakuStage}</div>}
              <div className="@container">{mergeStage}</div>
            </div>
          )}

          {canCancel && (
            <Tooltip>
              <TooltipTrigger asChild>
                <IconButton
                  variant="ghost"
                  // Constraint: xs resolves to size-7 (28px), the max height any
                  //   in-row control may take so the row stays at MIN_HEIGHT.
                  //   Bumping to sm (size-8 = 32px) would grow the row and
                  //   reintroduce the state-change height jump (see MIN_HEIGHT
                  //   @why; variants in animate-ui/components/buttons/icon.tsx).
                  size="xs"
                  onClick={onCancel}
                  className="text-muted-foreground hover:text-destructive shrink-0"
                >
                  <CircleX animateOnHover />
                </IconButton>
              </TooltipTrigger>
              <TooltipContent side="top" arrow>
                {t('video.cancel_download')}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      )}

      {isCancelling && !suppressStatusLabels && (
        <div
          className={`text-muted-foreground ${MIN_HEIGHT} flex items-center gap-2 text-sm`}
        >
          <div className="h-2 w-2 animate-pulse rounded-full bg-current" />
          <span>{t('video.download_cancelling')}</span>
        </div>
      )}

      {/* @why: Prefer isComplete. When cancel-all lands right after a merge
          finishes, status becomes 'cancelled' but the file is actually
          complete, so the "complete" view is accurate. Showing both is
          contradictory. */}
      {isCancelled && !isComplete && !suppressStatusLabels && (
        <div
          className={`text-muted-foreground ${MIN_HEIGHT} flex items-center text-sm`}
        >
          <span>{t('video.download_cancelled')}</span>
        </div>
      )}

      {(isPending || isWaitingForTurn) &&
        !isCancelling &&
        !suppressStatusLabels && (
          <div
            className={`text-muted-foreground ${MIN_HEIGHT} flex items-center gap-2 text-sm`}
          >
            <div className="h-2 w-2 animate-pulse rounded-full bg-current" />
            <span>{t('video.download_pending')}</span>
            {onCancel && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onCancel}
                className="text-muted-foreground hover:text-destructive ml-auto h-7 px-2 text-xs"
              >
                <CircleX animateOnHover className="size-4" />
                {t('actions.cancel')}
              </Button>
            )}
          </div>
        )}
    </div>
  )
}
