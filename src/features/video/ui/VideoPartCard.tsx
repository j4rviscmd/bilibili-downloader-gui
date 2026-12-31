import { interceptInvokeError } from '@/app/lib/invokeErrorHandler'
import type { RootState } from '@/app/store'
import { store } from '@/app/store'
import { IconButton } from '@/components/animate-ui/components/buttons/icon'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
} from '@/components/animate-ui/components/radix/accordion'
import { useVideoInfo } from '@/features/video'
import { formatDuration } from '@/features/video-search/lib/formatDuration'
import {
  fetchBangumiPartQualities,
  fetchPartQualities,
  fetchSubtitlesForPart,
} from '@/features/video/api/fetchVideoInfo'
import { usePartDownloadStatus } from '@/features/video/hooks/usePartDownloadStatus'
import { LAN_ALL, resolveTarget } from '@/features/video/lib/batchSettings'
import {
  AUDIO_QUALITIES_MAP,
  audioOptionIds,
  VIDEO_QUALITIES_MAP,
  VIDEO_QUALITIES_ORDER,
} from '@/features/video/lib/constants'
import {
  buildVideoFormSchema2,
  TITLE_MAX_LENGTH,
} from '@/features/video/lib/formSchema'
import { getStatusVisual } from '@/features/video/lib/statusVisual'
import { buildVideoUrl } from '@/features/video/lib/utils'
import {
  defaultSubtitleConfig,
  setAccordionOpen,
  setPartQualities,
  setPartSubtitles,
  setQualitiesLoading,
  setSubtitlesLoading,
  updateDanmakuConfig,
  updatePartSelected,
  updateSubtitleConfig,
} from '@/features/video/model/inputSlice'
import type { Video } from '@/features/video/types'
import { DanmakuSection } from '@/features/video/ui/DanmakuSection'
import { QualityRadioGroup } from '@/features/video/ui/QualityRadioGroup'
import { SubtitleSection } from '@/features/video/ui/SubtitleSection'
import { Checkbox } from '@/shared/animate-ui/radix/checkbox'
import { RadioGroup } from '@/shared/animate-ui/radix/radio-group'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/shared/animate-ui/radix/tooltip'
import { logger } from '@/shared/lib/logger'
import { mapBackendError } from '@/shared/lib/mapBackendError'
import { scrollElementWithinScroller } from '@/shared/lib/scroll'
import { cn } from '@/shared/lib/utils'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/shared/ui/form'
import { Input } from '@/shared/ui/input'
import { Skeleton } from '@/shared/ui/skeleton'
import { ThumbImage } from '@/shared/ui/ThumbImage'
import { toast } from '@/shared/ui/toast'
import { zodResolver } from '@hookform/resolvers/zod'
import { invoke } from '@tauri-apps/api/core'
import {
  AudioLines,
  Check,
  ChevronDown,
  Clapperboard,
  Copy,
  FilePlay,
  Info,
  Play,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useDispatch, useSelector } from 'react-redux'
import { z } from 'zod'

/**
 * Props for the VideoPartCard component.
 */
type Props = {
  /** Video data containing all parts and metadata. */
  video: Video
  /** 1-based page number indicating which part to display. */
  page: number
  /** Whether the title is a duplicate of another part's title. */
  isDuplicate?: boolean
  /** Opens the shared preview dialog for this part (owned by the page). */
  onThumbnailClick: () => void
}

/** Props for the UnavailableEpisodeWarning component. */
type UnavailableEpisodeWarningProps = {
  /** Episode status code. 13 = VIP-only, others = unavailable. */
  status?: number
}

/**
 * Warning component for unavailable bangumi episodes.
 *
 * Displays a styled alert based on the episode status:
 * - Status 13: VIP-only episode warning (amber color)
 * - Other statuses: General unavailable message (red color)
 *
 * @param props - Component props containing episode status
 * @returns A styled warning alert component
 *
 * @example
 * ```tsx
 * <UnavailableEpisodeWarning status={13} /> // Shows VIP warning
 * <UnavailableEpisodeWarning status={0} />  // Shows unavailable message
 * ```
 */
function UnavailableEpisodeWarning({ status }: UnavailableEpisodeWarningProps) {
  const { t } = useTranslation()

  if (status === 13) {
    return (
      <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
          <p className="font-medium text-amber-900 dark:text-amber-100">
            {t('video.bangumi_vip_only')}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm dark:border-red-800 dark:bg-red-950">
      <div className="flex items-center gap-2">
        <Info className="h-4 w-4 flex-shrink-0 text-red-600 dark:text-red-400" />
        <p className="font-medium text-red-900 dark:text-red-100">
          {t('video.bangumi_no_dash')}
        </p>
      </div>
    </div>
  )
}

/** Props for the QualitiesFetchErrorWarning component. */
type QualitiesFetchErrorWarningProps = {
  /** Raw backend error message (real cause) */
  error: string
}

/**
 * Warning shown when quality fetching itself failed (network, risk control,
 * parse errors) — distinct from genuinely unavailable streams, which render
 * UnavailableEpisodeWarning. Displays the real cause instead of guessing
 * "VIP-only episode" (issue #446).
 */
function QualitiesFetchErrorWarning({
  error,
}: QualitiesFetchErrorWarningProps) {
  const { t } = useTranslation()
  // ERR::* codes map to translation keys; only unmapped messages (e.g. raw
  // parse/network errors) show verbatim as the detail.
  const mappedKey = mapBackendError(error)
  const detail = mappedKey ? t(mappedKey) : error
  return (
    <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm dark:border-red-800 dark:bg-red-950">
      <div className="flex items-center gap-2">
        <Info className="h-4 w-4 flex-shrink-0 text-red-600 dark:text-red-400" />
        <p className="font-medium text-red-900 select-text dark:text-red-100">
          {t('video.qualities_fetch_failed', { detail })}
        </p>
      </div>
    </div>
  )
}

// Why: a fetch can resolve after another video loads; partInputs slots are
// keyed by part index, so a stale result must not overwrite the new video's
// same-numbered part (VideoPartCard.test.tsx stale-fetch cases).
const isDisplayedPart = (bvid: string, partIndex: number, cid: number) => {
  const state = store.getState()
  return (
    state.video.bvid === bvid && state.input.partInputs[partIndex]?.cid === cid
  )
}

/**
 * Video part configuration card component.
 *
 * Displays thumbnail, filename input, quality selectors, and download
 * progress. Changes are auto-saved on blur. Shows a warning for
 * duplicate titles. Wrapped with `React.memo` to skip re-renders when
 * props are shallowly equal.
 *
 * Always full mode (issue #691): the compact swap is abolished. The card
 * carries a status badge resolved by `videoId`+`cid`, so background queue
 * downloads of other videos never light this card up. The form is only
 * disabled while THIS part is active in the queue (pending/running/
 * cancelling) — edits after that point cannot affect the enqueued
 * payload anyway (it was snapshotted at enqueue time).
 */
const VideoPartCard = memo(function VideoPartCard({
  video,
  page,
  isDuplicate,
  onThumbnailClick,
}: Props) {
  const { onValid2, videoId } = useVideoInfo()
  const { t } = useTranslation()
  const disabled = video.parts.length === 0
  const videoPart = video.parts[page - 1]

  // Badge/status scope: videoId+cid (latest queue item wins). videoId is
  // null only before a valid URL resolves; the parts list is empty then, so
  // the fallback is inert in practice.
  const downloadStatus = usePartDownloadStatus(videoId ?? '', videoPart.cid)

  const partInput = useSelector(
    (state: RootState) => state.input.partInputs[page - 1],
  )
  const isLoggedIn = useSelector((state: RootState) => state.user.data.isLogin)
  // Why: availability is a bare membership check with no per-option cause,
  // so only login state can distinguish the reasons (issues #584, #713)
  const qualityUnavailableReason = isLoggedIn
    ? t('video.quality_unavailable_logged_in')
    : t('video.quality_requires_vip_or_login')
  const selected = partInput?.selected ?? true

  const dispatch = useDispatch()

  // Track previous queue status to detect the settle transition
  const prevStatusRef = useRef(downloadStatus.status)

  // Deselect exactly when this part's queue item settles as done: the
  // selection belongs to the search form, and a finished part shouldn't be
  // re-enqueued by a later Download click. Scoped to this videoId+cid, so a
  // background session completing never touches this card.
  useEffect(() => {
    const wasStatus = prevStatusRef.current
    prevStatusRef.current = downloadStatus.status
    if (wasStatus !== 'done' && downloadStatus.status === 'done' && selected) {
      dispatch(updatePartSelected({ index: page - 1, selected: false }))
    }
  }, [downloadStatus.status, selected, page, dispatch])

  const subtitle = partInput?.subtitle
  const isSubtitleInvalid =
    subtitle && subtitle.mode !== 'off' && !subtitle.selectedLans?.length
  const subtitles = partInput?.subtitles
  const subtitlesLoading = partInput?.subtitlesLoading ?? false

  const videoQualities = partInput?.videoQualities
  const audioQualities = partInput?.audioQualities
  const qualitiesLoading = partInput?.qualitiesLoading ?? false
  const qualitiesError = partInput?.qualitiesError
  const isPreview = partInput?.isPreview ?? false
  const resolvedQuality = partInput?.resolvedQuality

  // Shared by both the compact card and the full-mode progress block so the
  // two can never disagree about which stages to render.
  // isSilentVideo: no audio track exists at all (issue #446) — drives the
  // no-audio-track banner (vs. the durl embedded-audio one). Before
  // resolution the qualities fetch is the only signal: an empty audio list
  // separates durl (embedded audio) from silent (audioAbsent flag).
  // (The hasEmbeddedAudio counterpart left with the progress detail: stage
  // hiding is now /downloads' concern via the expectedStages snapshot.)
  const audioAbsentFlag = partInput?.audioAbsent ?? false
  const emptyAudioList =
    audioQualities !== undefined && audioQualities.length === 0
  // Effective per-part targets (mockup .pmeta pills): an explicit user
  // choice beats the batch target; with neither, undefined means "auto" —
  // the enqueue passes no quality and the backend picks each part's
  // highest available stream (the same resolution the enqueue applies).
  // Pure state: the pills render immediately for every part, with no
  // per-part fetch behind them.
  const batch = useSelector((state: RootState) => state.input.batchSettings)
  const effectiveVideoQuality = partInput?.videoQualityExplicit
    ? partInput?.videoQuality
    : batch?.videoQuality
  const effectiveAudioQuality = partInput?.audioQualityExplicit
    ? partInput?.audioQuality
    : batch?.audioQuality
  // Auto preview: with no explicit pick and no batch target the backend
  // takes each manifest's top stream; the fetched lists are sorted
  // highest-first (convert_qualities), so [0] is the tier the download
  // will actually use. Unfetched parts keep the generic auto label.
  const autoVideoTier = videoQualities?.[0]?.id
  const autoAudioTier = audioQualities?.[0]?.id
  // Once a download starts, the backend reports the actual tiers it
  // selected (download-quality-resolved). Those outrank the auto preview:
  // authoritative even for parts whose panel never opened (no fetched
  // list to preview from) and the value the file will really have.
  const resolvedVideoTier = resolvedQuality?.videoQuality
  const resolvedAudioTier = resolvedQuality?.audioQuality
  // True when the pill falls back to the generic auto label — exposed as
  // data-auto so locale-agnostic E2E can tell the auto state from a tier.
  const videoAuto =
    !effectiveVideoQuality && resolvedVideoTier == null && autoVideoTier == null
  const audioAuto =
    !effectiveAudioQuality && resolvedAudioTier == null && autoAudioTier == null
  const effectiveSubtitle = partInput?.subtitleExplicit
    ? partInput?.subtitle
    : batch?.subtitle
  const effectiveDanmaku = partInput?.danmakuExplicit
    ? partInput?.danmaku
    : (batch?.danmaku ?? partInput?.danmaku)
  const danmakuBurnedIn = partInput?.resolvedSubtitle?.danmakuBurnedIn === true

  const isSilentVideo = resolvedQuality
    ? resolvedQuality.audioAbsent
    : audioAbsentFlag && emptyAudioList

  /**
   * Whether any quality (video or audio) was substituted with a fallback
   * due to the originally requested quality being unavailable.
   * Drives the warning icon in the accordion trigger.
   *
   * WHY: codec fallback is excluded. The codec is governed by the global
   * videoCodecPriority setting, and the preferred codec being absent from
   * the manifest leaves no alternative to choose, so warning on it would
   * fire on nearly every AVC-only video with pure noise.
   */
  // Caution: `videoCodecFallback` (sent by the backend
  // download-quality-resolved event and stored via inputSlice
  // setResolvedQuality) is deliberately kept end-to-end despite being
  // unread by the UI today — it may feed a future codec indication.
  // Introduced in PR #460 (a17c8da); removal decided against 2026-09.
  const hasFallback = useMemo(() => {
    if (!resolvedQuality) return false
    return (
      resolvedQuality.videoQualityFallback ||
      resolvedQuality.audioQualityFallback
    )
  }, [resolvedQuality])

  /**
   * Pre-download prediction: the part's selected (batch or manual) video
   * quality is not in this part's fetched availability, so the download
   * will resolve to the nearest quality below it. Drives the amber pill
   * next to the title (batch target landing on a part that lacks it).
   */
  // Resolved actual (download-quality-resolved event): when the backend
  // substituted the target, show the real value — requested→actual.
  const resolvedVideoActual = useMemo(() => {
    if (!resolvedQuality || !resolvedQuality.videoQualityFallback) return null
    return resolvedQuality.videoQuality
  }, [resolvedQuality])
  const predictedAdjustment = useMemo(() => {
    const target = effectiveVideoQuality ? Number(effectiveVideoQuality) : null
    if (target == null || !videoQualities) return null
    const available = videoQualities.map((q) => q.id)
    const resolved = resolveTarget(target, available, VIDEO_QUALITIES_ORDER)
    return resolved !== target ? resolved : null
  }, [effectiveVideoQuality, videoQualities])

  /**
   * Queue status badge (issue #691): resolved by `videoId`+`cid`, so only
   * this part's own queue item can light it up. Rendered only when the part
   * has a queue item — never-downloaded parts show no badge. `data-status`
   * keeps the E2E anchor that the abolished compact row used to carry.
   */
  const queueBadge = downloadStatus.status ? (
    <span
      data-status={downloadStatus.status}
      className="bg-muted inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium"
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          getStatusVisual(downloadStatus.status).dotClass,
        )}
        aria-hidden
      />
      {t(getStatusVisual(downloadStatus.status).labelKey)}
    </span>
  ) : null
  const handleOpenFile = useCallback(async () => {
    if (!downloadStatus.outputPath) return
    await invoke('open_file', { path: downloadStatus.outputPath }).catch(
      (e) => {
        logger.error('Failed to open file', e)
      },
    )
  }, [downloadStatus.outputPath])

  /**
   * Duration overlay on the thumbnail (m:ss, e.g. 2:05). Standard video-card
   * convention: on the image, so the card no longer needs a metadata row.
   */
  // Note: pointer-events-none is load-bearing, not cosmetic: on the thumbnail
  // branch the badge sits on top of the full-inset preview button and would
  // otherwise swallow clicks aimed at that corner.
  const durationBadge = (
    <span className="pointer-events-none absolute right-1 bottom-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] leading-none font-medium text-white tabular-nums">
      {formatDuration(videoPart.duration)}
    </span>
  )

  // Shared slot classes for both thumbnail branches. Why explicit size: the
  // grid's thumb track is auto-sized, so a bare h-full/w-full item collapses
  // it to the icon width instead of filling the slot.
  const thumbSlotClass = 'relative w-26 shrink-0 overflow-hidden rounded-lg'

  /**
   * Controlled value for the Accordion component derived from Redux state.
   * An empty array closes the accordion; `['options']` opens it.
   */
  const accordionValue = useMemo(
    () => (partInput?.accordionOpen ? ['options'] : []),
    [partInput?.accordionOpen],
  )

  const mountedRef = useRef(false)
  useEffect(() => {
    mountedRef.current = true
  }, [])

  // Debounce timer for deferred title validation. Holds the pending
  // timeout so it can be cancelled on blur or unmount.
  const titleDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Cancel any pending debounced validation. Used on blur (so the
  // form-level onBlur flushes the save once) and on unmount (to avoid
  // updating form state after the component is gone). The null guard
  // also narrows the ref type for clearTimeout.
  const cancelPendingTitleValidation = useCallback(() => {
    if (titleDebounceRef.current) {
      clearTimeout(titleDebounceRef.current)
      titleDebounceRef.current = null
    }
  }, [])

  // Constraint: Relies on `cancelPendingTitleValidation` staying referentially
  // stable (its useCallback above uses `[]` deps) so cleanup fires only on
  // unmount. Adding deps to that useCallback would re-run this effect on every
  // render, clearing the in-flight timer each keystroke and silently disabling
  // the debounced validation.
  useEffect(() => {
    return cancelPendingTitleValidation
  }, [cancelPendingTitleValidation])

  /**
   * Transition override applied only on initial mount when the accordion is
   * already open (e.g. restored from Redux state). Prevents the animated
   * expand from playing on page load by forcing zero duration.
   */
  const accordionTransition =
    !mountedRef.current && partInput?.accordionOpen
      ? { duration: 0 }
      : undefined

  /** Ref attached to the card root for scroll-into-view on expand. */
  const cardRef = useRef<HTMLDivElement>(null)

  /**
   * Reveals this card by scrolling only its owning page scroller (never
   * outer overflow-hidden boxes — see scrollElementWithinScroller).
   * Uses a timeout to allow the expand animation (350ms) to settle.
   */
  const scrollCardIntoView = useCallback(() => {
    setTimeout(() => {
      if (cardRef.current) {
        scrollElementWithinScroller(cardRef.current, 8)
      }
    }, 400)
  }, [])

  /**
   * Fetches quality options for the current video part.
   */
  const doFetchQualities = useCallback(
    async (partIndex: number, isBangumi: boolean, epId: number | undefined) => {
      const isStale = () =>
        !isDisplayedPart(video.bvid, partIndex, videoPart.cid)
      try {
        // Regular videos: [vq, aq, audioAbsent]; bangumi: [vq, aq, isPreview]
        // (bangumi manifests always carry audio when downloadable).
        const [vq, aq, third] =
          isBangumi && epId
            ? await fetchBangumiPartQualities(epId, videoPart.cid)
            : await fetchPartQualities(video.bvid, videoPart.cid)
        if (isStale()) return
        store.dispatch(
          setPartQualities({
            index: partIndex,
            videoQualities: vq,
            audioQualities: aq,
            // Bangumi's null isPreview normalizes to undefined
            isPreview: isBangumi ? (third ?? undefined) : undefined,
            audioAbsent: !isBangumi && third === true,
          }),
        )
      } catch (e) {
        if (isStale()) return
        const message = await interceptInvokeError(store, e)
        // Why: interceptInvokeError awaits the cookie refresh on
        // ERR::UNAUTHORIZED, so the displayed video can change during the
        // await before this failure is dispatched (VideoPartCard.test.tsx).
        if (isStale()) return
        if (message) {
          logger.error('Failed to fetch qualities', message)
        }
        store.dispatch(
          setPartQualities({
            index: partIndex,
            videoQualities: [],
            audioQualities: [],
            // Keep the real cause so the card can show why streams are
            // empty instead of the misleading VIP-only guess (issue #446).
            // Unauthorized session expiry already toasted; still mark the
            // card so the banner reflects the fetch failure.
            qualitiesError: message ?? String(e),
          }),
        )
      }
    },
    [video.bvid, videoPart.cid],
  )

  /**
   * Fetches subtitle options for the current video part.
   */
  const doFetchSubtitles = useCallback(
    async (partIndex: number) => {
      const isStale = () =>
        !isDisplayedPart(video.bvid, partIndex, videoPart.cid)
      try {
        const fetchedSubtitles = await fetchSubtitlesForPart(
          video.bvid,
          videoPart.cid,
        )
        if (isStale()) return
        store.dispatch(
          setPartSubtitles({ index: partIndex, subtitles: fetchedSubtitles }),
        )
      } catch (e) {
        if (isStale()) return
        const message = await interceptInvokeError(store, e)
        // Why: interceptInvokeError awaits the cookie refresh on
        // ERR::UNAUTHORIZED, so the displayed video can change during the
        // await before this failure is dispatched (VideoPartCard.test.tsx).
        if (isStale()) return
        if (message) {
          logger.error('Failed to fetch subtitles', message)
          // ERR::* codes map to localized messages; unknown raw errors
          // stay log-only so parse hiccups don't spam toasts (#872).
          const key = mapBackendError(message)
          if (key) toast.error(t(key))
        }
        store.dispatch(setPartSubtitles({ index: partIndex, subtitles: [] }))
      }
    },
    [video.bvid, videoPart.cid, t],
  )

  /**
   * Handles accordion open/close state changes.
   * Fetches qualities and subtitles in parallel when the accordion is
   * opened for the first time. Scrolls the card top into view on open.
   */
  const handleAccordionChange = useCallback(
    async (value: string[]) => {
      const isOpen = value.includes('options')
      const partIndex = page - 1
      store.dispatch(setAccordionOpen({ index: partIndex, open: isOpen }))

      if (!isOpen) return

      // Scroll card top into view after expand animation (350ms)
      scrollCardIntoView()

      const isBangumi = video.contentType === 'bangumi'
      const epId = videoPart.epId
      const shouldFetchQualities =
        videoQualities === undefined && !qualitiesLoading
      const shouldFetchSubtitles = subtitles === undefined && !subtitlesLoading
      const isVipOnly = isBangumi && !epId

      if (shouldFetchQualities) {
        if (isVipOnly) {
          // VIP-only bangumi without epId - no qualities available
          store.dispatch(
            setPartQualities({
              index: partIndex,
              videoQualities: [],
              audioQualities: [],
            }),
          )
        } else {
          store.dispatch(
            setQualitiesLoading({ index: partIndex, loading: true }),
          )
        }
      }
      if (shouldFetchSubtitles) {
        store.dispatch(setSubtitlesLoading({ index: partIndex, loading: true }))
      }

      // Fetch data in parallel
      const tasks: Promise<void>[] = []
      if (shouldFetchQualities && !isVipOnly) {
        tasks.push(doFetchQualities(partIndex, isBangumi, epId))
      }
      if (shouldFetchSubtitles) {
        tasks.push(doFetchSubtitles(partIndex))
      }
      await Promise.all(tasks)
    },
    [
      page,
      video.contentType,
      videoPart.epId,
      videoQualities,
      qualitiesLoading,
      subtitles,
      subtitlesLoading,
      doFetchQualities,
      doFetchSubtitles,
    ],
  )

  /**
   * Checks if a quality ID is available for the current video part.
   * @param qualityId - The quality ID to check
   * @param type - Either 'video' or 'audio'
   * @returns True if the quality is available
   */
  const isQualityAvailable = useCallback(
    (qualityId: number, type: 'video' | 'audio') => {
      const qualities =
        type === 'video' ? (videoQualities ?? []) : (audioQualities ?? [])
      return qualities.some((q) => q.id === qualityId)
    },
    [videoQualities, audioQualities],
  )

  /**
   * Handles checkbox selection state changes for the video part.
   */
  const handleSelectedChange = useCallback(
    (checked: boolean | 'indeterminate') => {
      store.dispatch(
        updatePartSelected({ index: page - 1, selected: checked === true }),
      )
    },
    [page],
  )

  /**
   * Handles subtitle configuration changes.
   * Dispatches the updated config to Redux store.
   * Scrolls card into view when switching from off to soft/hard mode.
   */
  const handleSubtitleConfigChange = useCallback(
    (config: Parameters<typeof updateSubtitleConfig>[0]['config']) => {
      const prevMode = subtitle?.mode ?? 'off'
      // Always a USER action (the section renders only inside the panel)
      // → marks the part as explicit so batch targets no longer win.
      store.dispatch(
        updateSubtitleConfig({ index: page - 1, config, explicit: true }),
      )
      if (prevMode === 'off' && config.mode !== 'off') {
        scrollCardIntoView()
      }
    },
    [page, subtitle?.mode, scrollCardIntoView],
  )

  const handleDanmakuChange = useCallback(
    (checked: boolean) => {
      store.dispatch(
        updateDanmakuConfig({
          index: page - 1,
          value: checked,
          explicit: true,
        }),
      )
    },
    [page],
  )

  // Per-part URL copy (mockup plan C): one quiet icon at the row's right
  // end. The full URL lives in the tooltip; "open in browser" deliberately
  // stays in the preview dialog (VideoPreviewDialog) instead of the row.
  const partUrl = buildVideoUrl(video.bvid, page)
  const [urlCopied, setUrlCopied] = useState(false)
  // Note: mirrors the copy-URL handlers in FavoriteItem/HistoryItem/
  // WatchHistoryItem — history.* toast keys are shared across features
  // (exception to AGENTS.md's {feature}.* naming), as is the 2000ms reset.
  const handleCopyPartUrl = async () => {
    try {
      await navigator.clipboard.writeText(partUrl)
      setUrlCopied(true)
      toast.success(t('history.copySuccess'))
      setTimeout(() => setUrlCopied(false), 2000)
    } catch {
      toast.error(t('history.copyFailed'))
    }
  }

  const schema2 = useMemo(() => buildVideoFormSchema2(t), [t])

  // Why: defaultTitle is assembled by the backend (build_default_part_title in
  // src-tauri/src/utils/sanitize.rs, honoring omitDuplicatePartTitle). Do not
  // re-derive it here: the removed computeDefaultTitle compared the sanitized
  // title against the raw part name and missed real duplicates.
  // Plain const: defaultValues are only read on mount, and strings have
  // no referential identity for useMemo to preserve.
  const initialTitle = partInput?.title ?? videoPart.defaultTitle

  const form = useForm<z.infer<typeof schema2>>({
    resolver: zodResolver(schema2),
    defaultValues: {
      title: initialTitle,
      videoQuality: partInput?.videoQuality || '',
      audioQuality: partInput?.audioQuality || '',
    },
  })

  useEffect(() => {
    if (!video || video.parts.length === 0 || video.parts[0].cid === 0) return

    const title = partInput?.title ?? videoPart.defaultTitle
    form.setValue('title', title, { shouldValidate: true })
  }, [video, partInput?.title, form, videoPart])

  useEffect(() => {
    const hasAudioQualities = (audioQualities?.length ?? 0) > 0
    if (!videoQualities || videoQualities.length === 0) return

    const videoQuality = partInput?.videoQuality || String(videoQualities[0].id)
    const audioQuality = hasAudioQualities
      ? partInput?.audioQuality || String(audioQualities![0].id)
      : ''

    form.setValue('videoQuality', videoQuality, { shouldValidate: true })
    form.setValue('audioQuality', audioQuality, { shouldValidate: true })

    const needsVideoQuality = !partInput?.videoQuality
    const needsAudioQuality = hasAudioQualities && !partInput?.audioQuality
    if (needsVideoQuality || needsAudioQuality) {
      const title = partInput?.title ?? videoPart.defaultTitle
      form.trigger().then((isValid) => {
        if (isValid) {
          onValid2(page - 1, title, videoQuality, audioQuality)
        }
      })
    }
  }, [
    videoQualities?.length,
    audioQualities?.length,
    partInput?.videoQuality,
    partInput?.audioQuality,
    partInput?.title,
    form,
    onValid2,
    page,
    videoPart.defaultTitle,
  ])

  /**
   * Form submission handler that dispatches validated form data to Redux.
   * Called on form submit and blur events for auto-save behavior.
   */
  const onSubmit = useCallback(
    (data: z.infer<typeof schema2>) => {
      // Field-level dirtiness marks USER choices: the auto-seed path
      // calls onValid2 directly without flags, so only real edits set
      // explicitness (which then outranks the batch target).
      const vqDirty = form.getFieldState('videoQuality').isDirty
      const aqDirty = form.getFieldState('audioQuality').isDirty
      onValid2(page - 1, data.title, data.videoQuality, data.audioQuality, {
        ...(vqDirty !== undefined && { videoQuality: vqDirty }),
        ...(aqDirty !== undefined && { audioQuality: aqDirty }),
      })
    },
    [form, onValid2, page],
  )

  /**
   * Persists a quality radio pick to the store immediately.
   *
   * The blur auto-save cannot be the only path: a radio pick followed by
   * the Ctrl+Enter download shortcut never blurs the form, and WebDriver
   * clicks do not move focus either, so the pick would silently never
   * reach the enqueue snapshot (the seeded ladder-top would download
   * instead — observed 2026-10-25). Guarded by form.trigger() like the
   * auto-seed path so a mid-edit invalid title stays out of the store.
   */
  const handleQualityFlush = useCallback(
    (kind: 'videoQuality' | 'audioQuality') => {
      form.trigger().then((isValid) => {
        if (!isValid) return
        const { title, videoQuality, audioQuality } = form.getValues()
        onValid2(page - 1, title, videoQuality, audioQuality, {
          [kind]: true,
        })
      })
    },
    [form, onValid2, page],
  )

  // Live title value drives the reset button's disabled state.
  const isDefaultTitle = form.watch('title') === videoPart.defaultTitle

  /**
   * Restores the backend-built default part title and flushes the save
   * immediately (same contract as the debounced auto-save, no blur needed).
   */
  const handleResetTitle = useCallback(() => {
    cancelPendingTitleValidation()
    form.setValue('title', videoPart.defaultTitle, { shouldValidate: true })
    void form.handleSubmit(onSubmit)()
  }, [cancelPendingTitleValidation, form, onSubmit, videoPart.defaultTitle])

  /**
   * Bangumi preview badge for the title row; the tooltip carries the
   * longer paywall-preview explanation.
   */
  const previewBadge = (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-200">
          {t('video.bangumi_preview_badge')}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="whitespace-nowrap">
        <p className="text-sm">{t('video.bangumi_preview_tooltip')}</p>
      </TooltipContent>
    </Tooltip>
  )

  /**
   * Reset-to-default title button for the title row. Why the span wrapper
   * inside TooltipTrigger: a disabled button's pointer-events: none would
   * swallow hover, leaving this tooltip (the button's only label)
   * unreachable.
   */
  const resetTitleControl = (
    <Tooltip>
      <TooltipTrigger asChild>
        <span>
          <button
            type="button"
            onClick={handleResetTitle}
            disabled={isDefaultTitle}
            aria-label={t('video.reset_title')}
            className="text-muted-foreground hover:bg-muted focus-visible:ring-ring/50 inline-flex size-6 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50"
          >
            <RotateCcw className="size-3.5" aria-hidden />
          </button>
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" arrow>
        {isDefaultTitle
          ? t('video.reset_title_already_default')
          : t('video.reset_title')}
      </TooltipContent>
    </Tooltip>
  )

  return (
    // Compact part card (mockup .part): while selected, an inner brand ring
    // marks the state. It is drawn INSIDE the border box (inset shadow) so
    // no selection ink ever paints outside the card — the sticky
    // BatchSettingsBar is the same width as the cards, and any outside ink
    // would leak past its edges while cards scroll under it.
    <div
      ref={cardRef}
      className={cn(
        'bg-card border-border mb-2 rounded-xl border transition-shadow',
        selected && 'shadow-[inset_0_0_0_1px_var(--brand)]',
      )}
    >
      <Form {...form}>
        {/* The form stays editable while the part is queued/running by
            design (replace semantics): the enqueued payload is a snapshot,
            edits never leak into it, and pressing Download again swaps a
            pending part in place / re-queues a running one. */}
        <fieldset disabled={disabled}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            onBlur={form.handleSubmit(onSubmit)}
            className="block"
          >
            {/* Compact row (mockup .part-row): 44px checkbox hit area,
                P badge, 104px thumbnail, inline title + pills, per-part
                toggle. min-w-0 on the title column keeps long filenames
                from stretching the row past the list width. */}
            <div className="group/row flex items-center gap-2.5 px-2.5 py-2">
              <span className="flex size-11 shrink-0 items-center justify-center">
                <Checkbox
                  checked={selected}
                  onCheckedChange={handleSelectedChange}
                  size="lg"
                  /* Brand pink fill per the mockup's .check — scoped here
                     so other checkboxes app-wide keep the theme primary. */
                  className="[&[data-state=checked],&[data-state=indeterminate]]:border-brand [&[data-state=checked],&[data-state=indeterminate]]:bg-brand [&[data-state=checked],&[data-state=indeterminate]]:text-white"
                />
              </span>
              <span
                className={cn(
                  'min-w-8 shrink-0 rounded-full px-1.5 py-0.5 text-center text-[10.5px] font-bold tabular-nums',
                  selected
                    ? 'bg-brand-strong/10 text-brand-strong dark:text-brand'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                P{page}
              </span>
              {/* Why group/thumb + sibling button: same reveal pattern
                as the video search grid's play overlay (VideoCardGrid)
                — the scrim + play icon appear on hover/focus-visible, so
                the control stays hidden until wanted but is
                keyboard-discoverable. A URL-less slot keeps the badge
                but drops the overlay; a FAILED load keeps it — preview
                playback works without the thumbnail. */}
              <span className={cn('group/thumb', thumbSlotClass)}>
                <ThumbImage
                  src={videoPart.thumbnail.url}
                  alt={t('video.thumbnail_alt', {
                    part: videoPart.part,
                  })}
                  className="block aspect-video w-full object-cover"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
                {videoPart.thumbnail.url && (
                  <button
                    type="button"
                    onClick={onThumbnailClick}
                    aria-label={t('videoSearch.previewPlay')}
                    className="focus-visible:ring-ring/50 absolute inset-0 flex items-center justify-center rounded-lg bg-black/0 text-white opacity-0 transition outline-none group-hover/thumb:bg-black/40 group-hover/thumb:opacity-100 focus-visible:bg-black/40 focus-visible:opacity-100 focus-visible:ring-[3px]"
                  >
                    <Play
                      className="size-6 fill-current drop-shadow"
                      aria-hidden
                    />
                  </button>
                )}
                {durationBadge}
              </span>

              {/* Title (single line) + meta pills. */}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem className="space-y-0">
                      <div className="flex items-center gap-1">
                        <FormControl>
                          <Input
                            placeholder={t('video.title_placeholder')}
                            aria-label={t('video.title_label')}
                            className="hover:border-border focus-visible:border-brand-strong focus-visible:bg-card focus-visible:ring-brand-strong/25 h-8 border-transparent bg-transparent px-2 text-[13px] font-medium shadow-none dark:bg-transparent"
                            value={field.value}
                            onChange={(e) => {
                              field.onChange(e.target.value)

                              // Debounce validation so it only fires after
                              // the user pauses typing, avoiding noisy
                              // per-keystroke error flashes. When valid, also
                              // flush the auto-save so the download-ready
                              // state updates without requiring blur.
                              cancelPendingTitleValidation()
                              titleDebounceRef.current = setTimeout(() => {
                                void form.trigger('title').then((isValid) => {
                                  if (isValid) {
                                    void form.handleSubmit(onSubmit)()
                                  }
                                })
                              }, 500)
                            }}
                            onBlur={() => {
                              // Cancel any not-yet-fired debounce timer so the
                              // form-level onBlur flushes the save once. If the
                              // timer already fired, the extra dispatch is
                              // idempotent (same title value).
                              cancelPendingTitleValidation()
                              field.onBlur()
                            }}
                          />
                        </FormControl>
                        {resetTitleControl}
                      </div>
                      {selected && <FormMessage />}
                      {field.value.length > TITLE_MAX_LENGTH && (
                        <p className="flex items-center gap-1 px-2 text-xs text-amber-700 dark:text-amber-400">
                          {/* Warning icon mirrors the quality warn pill so
                              both download-affecting notices read alike. */}
                          <TriangleAlert
                            className="size-3 shrink-0"
                            aria-hidden
                          />
                          {t('validation.video.title.trim_notice', {
                            count: TITLE_MAX_LENGTH,
                          })}
                        </p>
                      )}
                    </FormItem>
                  )}
                />
                <div className="flex flex-wrap items-center gap-1.5 px-2">
                  <span
                    data-testid="pill-video"
                    data-auto={videoAuto ? 'true' : undefined}
                    className="bg-muted text-muted-foreground inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                  >
                    <Clapperboard className="size-3 shrink-0" aria-hidden />
                    {effectiveVideoQuality
                      ? (VIDEO_QUALITIES_MAP[Number(effectiveVideoQuality)] ??
                        effectiveVideoQuality)
                      : resolvedVideoTier != null
                        ? (VIDEO_QUALITIES_MAP[resolvedVideoTier] ??
                          String(resolvedVideoTier))
                        : autoVideoTier != null
                          ? (VIDEO_QUALITIES_MAP[autoVideoTier] ??
                            String(autoVideoTier))
                          : t('search.quality_auto')}
                  </span>
                  {!isSilentVideo && (
                    <span
                      data-testid="pill-audio"
                      data-auto={audioAuto ? 'true' : undefined}
                      className="bg-muted text-muted-foreground inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                    >
                      <AudioLines className="size-3 shrink-0" aria-hidden />
                      {effectiveAudioQuality
                        ? (AUDIO_QUALITIES_MAP[Number(effectiveAudioQuality)] ??
                          effectiveAudioQuality)
                        : resolvedAudioTier != null
                          ? (AUDIO_QUALITIES_MAP[resolvedAudioTier] ??
                            String(resolvedAudioTier))
                          : autoAudioTier != null
                            ? (AUDIO_QUALITIES_MAP[autoAudioTier] ??
                              String(autoAudioTier))
                            : t('search.quality_auto')}
                    </span>
                  )}
                  {effectiveSubtitle && effectiveSubtitle.mode !== 'off' && (
                    <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[11px] font-medium">
                      {t('video.subtitle')}:{' '}
                      {effectiveSubtitle.selectedLans.includes(LAN_ALL)
                        ? t('search.subtitle_all_langs')
                        : t('video.subtitle_n_languages', {
                            count: effectiveSubtitle.selectedLans.length,
                          })}
                    </span>
                  )}
                  {(effectiveDanmaku || danmakuBurnedIn) && (
                    <span
                      data-testid={`part-danmaku-badge-${page}`}
                      data-burned-in={
                        partInput?.resolvedSubtitle
                          ? String(partInput.resolvedSubtitle.danmakuBurnedIn)
                          : undefined
                      }
                      className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[11px] font-medium"
                    >
                      {t(
                        danmakuBurnedIn
                          ? 'video.danmaku_burned'
                          : 'video.danmaku',
                      )}
                    </span>
                  )}
                  {(predictedAdjustment != null ||
                    resolvedVideoActual != null) && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
                      <TriangleAlert className="size-3 shrink-0" aria-hidden />
                      {VIDEO_QUALITIES_MAP[
                        Number(effectiveVideoQuality ?? partInput?.videoQuality)
                      ] ?? effectiveVideoQuality}
                      {'→'}
                      {VIDEO_QUALITIES_MAP[
                        resolvedVideoActual ?? predictedAdjustment!
                      ] ??
                        resolvedVideoActual ??
                        predictedAdjustment}
                    </span>
                  )}
                  {isPreview && previewBadge}
                  {queueBadge}
                  {/* Why: deliberately mirrors finishedExtras in
                      src/pages/downloads/QueuePartRow.tsx but omits its
                      reveal-in-folder button — every part of this download
                      lands in the same folder, so a per-part folder shortcut
                      would be redundant. */}
                  {downloadStatus.status === 'done' &&
                    downloadStatus.outputPath && (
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
                    )}
                  {/* Why: the trigger is icon-only, so the accessible name
                      reuses the tooltip string — otherwise the fallback
                      warning is silent to screen readers and has no stable
                      hook for tests. */}
                  {hasFallback && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          className="text-amber-500"
                          role="img"
                          aria-label={t('video.quality_fallback_tooltip')}
                        >
                          <TriangleAlert className="size-3.5" aria-hidden />
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        <p className="text-sm">
                          {t('video.quality_fallback_tooltip')}
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              </div>

              {/* Per-part URL copy: dimmed until row hover/focus (opacity
                  transition only — no layout shift). Inherits the fieldset
                  disabled state (no parts resolved). */}
              <div className="shrink-0">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleCopyPartUrl}
                      aria-label={t('video.copy_part_url')}
                      className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 inline-flex size-7 items-center justify-center rounded-lg opacity-45 transition-opacity outline-none group-focus-within/row:opacity-100 group-hover/row:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px]"
                    >
                      {urlCopied ? (
                        <Check className="size-3.5" aria-hidden />
                      ) : (
                        <Copy className="size-3.5" aria-hidden />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    <p className="max-w-96 truncate text-sm">{partUrl}</p>
                  </TooltipContent>
                </Tooltip>
              </div>

              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void handleAccordionChange(
                      partInput?.accordionOpen ? [] : ['options'],
                    )
                  }
                  aria-expanded={partInput?.accordionOpen ?? false}
                  className={cn(
                    'text-muted-foreground hover:bg-muted hover:text-foreground inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors',
                    partInput?.accordionOpen &&
                      'bg-brand-strong/10 text-brand-strong hover:bg-brand-strong/15 dark:text-brand',
                  )}
                >
                  {t('video.options')}
                  <ChevronDown
                    className={cn(
                      'size-3.5 transition-transform',
                      partInput?.accordionOpen && 'rotate-180',
                    )}
                    aria-hidden
                  />
                </button>
              </div>
            </div>

            {/* Options Accordion */}
            <TooltipProvider delayDuration={200}>
              <Accordion
                type="multiple"
                className="w-full min-w-0"
                value={accordionValue}
                onValueChange={handleAccordionChange}
              >
                <AccordionItem value="options">
                  {/* No AccordionTrigger: the row's 個別設定 toggle owns the
                      open state (same handleAccordionChange), so a second
                      trigger would duplicate the control. */}
                  <AccordionContent
                    transition={accordionTransition}
                    className="bg-muted/40 rounded-b-xl border-t border-dashed px-3.5 pt-3 pb-3.5"
                  >
                    <div className="space-y-4">
                      {/* Unified loading skeleton: shown until all fetches complete */}
                      {qualitiesLoading ||
                      videoQualities === undefined ||
                      (subtitlesLoading && subtitles === undefined) ? (
                        <>
                          <div className="space-y-2">
                            <Skeleton className="h-4 w-16" />
                            <Skeleton className="h-[1.62rem] w-full" />
                          </div>
                          <div className="space-y-2">
                            <Skeleton className="h-4 w-16" />
                            <Skeleton className="h-[1.62rem] w-full" />
                          </div>
                          <div className="space-y-2">
                            <Skeleton className="h-4 w-16" />
                            <Skeleton className="h-[1.62rem] w-full" />
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Video Quality */}
                          {videoQualities.length === 0 ? (
                            qualitiesError ? (
                              <QualitiesFetchErrorWarning
                                error={qualitiesError}
                              />
                            ) : (
                              <UnavailableEpisodeWarning
                                status={videoPart.status ?? 0}
                              />
                            )
                          ) : (
                            <FormField
                              control={form.control}
                              name="videoQuality"
                              render={({ field }) => (
                                <FormItem>
                                  <div className="flex items-center gap-1.5">
                                    <FormLabel className="text-sm font-medium">
                                      {t('video.quality_label')}
                                    </FormLabel>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Info className="text-muted-foreground h-4 w-4 cursor-help" />
                                      </TooltipTrigger>
                                      <TooltipContent
                                        side="top"
                                        className="max-w-xs text-xs"
                                      >
                                        <p>{t('video.quality_description')}</p>
                                        <p className="mt-1">
                                          {t('video.quality_note')}
                                        </p>
                                      </TooltipContent>
                                    </Tooltip>
                                  </div>
                                  <FormControl>
                                    <RadioGroup
                                      value={String(field.value)}
                                      onValueChange={(value) => {
                                        field.onChange(value)
                                        handleQualityFlush('videoQuality')
                                      }}
                                    >
                                      <QualityRadioGroup
                                        idPrefix={`vq-${page}`}
                                        unavailableReason={
                                          qualityUnavailableReason
                                        }
                                        options={VIDEO_QUALITIES_ORDER.map(
                                          (id) => ({
                                            id: String(id),
                                            label:
                                              VIDEO_QUALITIES_MAP[id] ??
                                              String(id),
                                            isAvailable: isQualityAvailable(
                                              id,
                                              'video',
                                            ),
                                          }),
                                        )}
                                      />
                                    </RadioGroup>
                                  </FormControl>
                                  {selected && <FormMessage />}
                                </FormItem>
                              )}
                            />
                          )}

                          {/* Audio Quality Section */}
                          {(audioQualities?.length ?? 0) > 0 ? (
                            <div>
                              <div className="mb-2 flex items-center gap-1.5">
                                <span className="text-sm font-medium">
                                  {t('video.audio_quality_label')}
                                </span>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Info className="text-muted-foreground h-4 w-4 cursor-help" />
                                  </TooltipTrigger>
                                  <TooltipContent
                                    side="right"
                                    className="max-w-xs text-xs"
                                  >
                                    <p>
                                      {t('video.audio_quality_description')}
                                    </p>
                                    <p className="mt-1 whitespace-pre-line">
                                      {t('video.audio_quality_note')}
                                    </p>
                                  </TooltipContent>
                                </Tooltip>
                              </div>
                              <FormField
                                control={form.control}
                                name="audioQuality"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormControl>
                                      <RadioGroup
                                        value={String(field.value)}
                                        onValueChange={(value) => {
                                          field.onChange(value)
                                          handleQualityFlush('audioQuality')
                                        }}
                                      >
                                        <QualityRadioGroup
                                          idPrefix={`aq-${page}`}
                                          unavailableReason={
                                            qualityUnavailableReason
                                          }
                                          options={audioOptionIds(
                                            audioQualities,
                                          ).map((id) => ({
                                            id: String(id),
                                            label:
                                              AUDIO_QUALITIES_MAP[id] ??
                                              String(id),
                                            isAvailable: isQualityAvailable(
                                              id,
                                              'audio',
                                            ),
                                          }))}
                                        />
                                      </RadioGroup>
                                    </FormControl>
                                    {selected && <FormMessage />}
                                  </FormItem>
                                )}
                              />
                            </div>
                          ) : (
                            <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm dark:border-blue-800 dark:bg-blue-950">
                              <div className="flex items-center gap-2">
                                <Info className="h-4 w-4 flex-shrink-0 text-blue-600 dark:text-blue-400" />
                                <p className="text-blue-900 dark:text-blue-100">
                                  {isSilentVideo
                                    ? t('video.no_audio_track')
                                    : t('video.bangumi_audio_embedded')}
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Subtitle Section — rendered whenever the lazy
                              fetch has settled, even with zero tracks:
                              SubtitleSection shows an off-only selection. */}
                          {subtitles && (
                            <div>
                              <div className="mb-2 flex items-center gap-1.5">
                                <span className="text-sm font-medium">
                                  {t('video.subtitle')}
                                </span>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Info className="text-muted-foreground h-4 w-4 cursor-help" />
                                  </TooltipTrigger>
                                  <TooltipContent
                                    side="right"
                                    className="max-w-xs text-xs"
                                  >
                                    <p>{t('video.subtitle_description')}</p>
                                    <p className="mt-1">
                                      {t('video.subtitle_note')}
                                    </p>
                                  </TooltipContent>
                                </Tooltip>
                              </div>
                              <SubtitleSection
                                subtitles={subtitles}
                                config={
                                  partInput?.subtitle ?? defaultSubtitleConfig
                                }
                                disabled={disabled}
                                page={page}
                                onConfigChange={handleSubtitleConfigChange}
                              />
                            </div>
                          )}
                          <DanmakuSection
                            checked={effectiveDanmaku ?? false}
                            disabled={disabled}
                            page={page}
                            onCheckedChange={handleDanmakuChange}
                          />
                          {selected && isSubtitleInvalid && (
                            <div className="text-destructive text-xs">
                              {t('video.subtitle_select_required')}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </TooltipProvider>

            {/* Duplicate names are numbered at save time (informational,
                same tone as the trim notice) — never a download blocker. */}
            {isDuplicate && (
              <div className="col-span-full mt-1 px-2 text-xs text-amber-700 dark:text-amber-400">
                {t('validation.video.title.duplicate')}
              </div>
            )}
          </form>
        </fieldset>

        {/* No per-part progress detail here by design (issue #691): the
            search page's responsibility ends at enqueueing — the badge
            carries the state, the bottom bar the summary, and /downloads
            the stage detail and cancellation. */}
      </Form>
    </div>
  )
})

export default VideoPartCard
