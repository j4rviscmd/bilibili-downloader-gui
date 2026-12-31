// Subtitle DTOs moved to the queue domain (issue #691): enqueue payloads
// snapshot subtitle selections, so the canonical types live in
// shared/queue/types. Imported for local use and re-exported for
// compatibility.
import type { SubtitleConfig, SubtitleInfo } from '@/shared/queue/types'

export type { SubtitleConfig, SubtitleInfo }

/**
 * Content type identifier.
 */
export type ContentType = 'video' | 'bangumi'

/**
 * User input for a specific video part.
 *
 * Stores the selected quality options and custom filename for each part.
 */
export type PartInput = {
  /** Video part CID (unique identifier) */
  cid: number
  /** Part page number (1-indexed) */
  page: number
  /** Custom filename for this part */
  title: string
  /** Selected video quality ID as string (e.g., '80' for 1080p) */
  videoQuality: string
  /** Selected audio quality ID as string (e.g., '30216' for 64K) */
  audioQuality: string
  /** Whether this part is selected for download */
  selected: boolean
  /** Duration in seconds for progress calculation */
  duration: number
  /** Thumbnail URL for this part */
  thumbnailUrl?: string
  rawTitle?: string
  /** Subtitle configuration */
  subtitle: SubtitleConfig
  /** True when the USER chose this part's video quality (not the auto-seeded ladder default). */
  videoQualityExplicit?: boolean
  /** True when the USER chose this part's audio quality. */
  audioQualityExplicit?: boolean
  /** True when the USER configured this part's subtitles. */
  subtitleExplicit?: boolean
  danmaku: boolean
  danmakuExplicit?: boolean
  /** Available subtitles (lazy-loaded) */
  subtitles?: SubtitleInfo[]
  /** Whether subtitles are currently loading */
  subtitlesLoading?: boolean
  /** Available video qualities (lazy-loaded) */
  videoQualities?: VideoQuality[]
  /** Available audio qualities (lazy-loaded) */
  audioQualities?: AudioQuality[]
  /** Whether qualities are currently loading */
  qualitiesLoading?: boolean
  /** Error message when quality fetching failed (real cause for display) */
  qualitiesError?: string
  /** True when the source video has no audio track at all (issue #446) */
  audioAbsent?: boolean
  /** Whether the "other options" accordion is open (persisted for virtual scroll) */
  accordionOpen?: boolean
  /** Preview mode flag (only first 6 minutes available) for bangumi */
  isPreview?: boolean
  /** Resolved quality info (set after download starts) */
  resolvedQuality?: ResolvedQuality
  /** Resolved subtitle info (set after download starts) */
  resolvedSubtitle?: ResolvedSubtitle
}

/**
 * Pending download item from watch history or favorites.
 *
 * Stores the video identifier for automatic download initiation
 * when navigating from the watch history or favorites page.
 */
export type PendingDownload = {
  /** Bilibili video ID (e.g., 'BV1xx411c7XD') */
  bvid: string
  /** Part CID (unique identifier for the specific part), null for favorites */
  cid: number | null
  /** Part page number (1-indexed) */
  page: number
}

/**
 * Complete user input for a video download.
 */
export type Input = {
  /** Bilibili video URL */
  url: string
  /** Input settings for each video part */
  partInputs: PartInput[]
  /** Pending download from watch history navigation */
  pendingDownload: PendingDownload | null
  /**
   * Batch-level target settings for the NEXT enqueue. Applied at enqueue
   * time to parts WITHOUT an explicit per-part choice (resolution:
   * explicit per-part value > batch value > part default). Cleared on
   * every video refetch.
   */
  batchSettings: {
    videoQuality: string | null
    audioQuality: string | null
    subtitle: SubtitleConfig | null
    danmaku: boolean | null
  }
  /**
   * Batch-settings output directory override for the NEXT enqueue (null
   * keeps the settings' dlOutputPath). Cleared on every video refetch.
   */
  outputDirOverride?: string | null
}

export type VideoCollection = {
  id: number
  title: string
  mid?: number | null
  count: number
}

/**
 * Video metadata fetched from Bilibili.
 */
export type Video = {
  /** Video title */
  title: string
  /** Bilibili video ID (e.g., 'BV1xx411c7XD') */
  bvid: string
  /** AID; null for bangumi */
  aid?: number | null
  /** List of video parts (episodes) */
  parts: VideoPart[]
  /** Indicates whether quality options are limited due to missing cookies */
  isLimitedQuality: boolean
  /** Content type (video or bangumi) */
  contentType: ContentType
  /** Episode ID for bangumi content */
  epId?: number
  /** Season title for bangumi content */
  seasonTitle?: string
  /** Uploader display name (video path only; absent for bangumi). */
  ownerName?: string | null
  /** Uploader avatar URL. */
  ownerFace?: string | null
  /** Publish time (unix seconds). */
  pubdate?: number | null
  /** Play count. */
  viewCount?: number | null
  /** Comment count. */
  replyCount?: number | null
  /** Favorite count. */
  favoriteCount?: number | null
  collection?: VideoCollection | null
}

/**
 * Metadata for a single video part.
 */
export type VideoPart = {
  /** Part name/subtitle (original from Bilibili, for display) */
  part: string
  /** Sanitized part name with special character replacement and duplicate avoidance (for download filename) */
  sanitizedPart?: string
  /**
   * Default download filename combining the sanitized video title and part
   * name. When they match (trim-exact), the part name is omitted per the
   * `omitDuplicatePartTitle` setting.
   */
  defaultTitle: string
  rawTitle?: string
  /** Page number (1-indexed) */
  page: number
  /** Part CID (unique identifier) */
  cid: number
  /** Duration in seconds */
  duration: number
  /** Available video quality options */
  videoQualities: VideoQuality[]
  /** Available audio quality options */
  audioQualities: AudioQuality[]
  /** Part thumbnail image */
  thumbnail: Thumbnail
  /** Available subtitles for this part */
  subtitles: SubtitleInfo[]
  /** Episode ID for bangumi content */
  epId?: number
  /** Episode status (2=free, 13=VIP-only) for bangumi */
  status?: number
  /** AID for bangumi content */
  aid?: number
  /** Preview mode flag (only first 6 minutes available) */
  isPreview?: boolean
}

/**
 * Thumbnail image data.
 */
export type Thumbnail = {
  /** Thumbnail URL */
  url: string
}

/**
 * Video quality option.
 */
export type VideoQuality = {
  /** Quality label (e.g., '1080p', '720p60') */
  quality: string
  /** Quality ID (e.g., 80, 116) */
  id: number
}

/**
 * Audio quality option.
 */
export type AudioQuality = {
  /** Quality label (e.g., '64K', 'Hi-Res Lossless') */
  quality: string
  /** Quality ID (e.g., 30216, 30251) */
  id: number
}

/**
 * Resolved quality information from backend.
 *
 * Sent after quality selection to inform frontend of actual resolved
 * quality (may differ from user selection due to fallback).
 */
export type ResolvedQuality = {
  /** Resolved video quality ID */
  videoQuality: number
  /** Whether video quality was fallen back from user selection */
  videoQualityFallback: boolean
  /** Resolved video codec ID */
  videoCodecid: number
  /** Whether video codec was fallen back from user selection */
  videoCodecFallback: boolean
  /** Resolved audio quality ID (null for durl format or silent sources) */
  audioQuality: number | null
  /** Whether audio quality was fallen back from user selection */
  audioQualityFallback: boolean
  /** True when the source has no audio track at all (issue #446) */
  audioAbsent: boolean
  /** Whether this is a preview (only first 6 minutes available) */
  isPreview: boolean | null
}

/**
 * Resolved subtitle information from backend.
 *
 * Sent after subtitle processing to inform frontend of the actual
 * subtitle mode and language labels.
 */
export type ResolvedSubtitle = {
  /** Subtitle mode: 'off', 'soft', or 'hard' */
  subtitleMode: 'off' | 'soft' | 'hard'
  /** Language labels from Bilibili (e.g., 'Español', '日本語') */
  subtitleLanguageLabels: string[]
  danmakuBurnedIn: boolean
}

/**
 * Payload for download-quality-resolved event.
 */
export type QualityResolvedPayload = {
  downloadId: string
  page: number
} & ResolvedQuality

/**
 * Payload for download-subtitle-resolved event.
 */
export type SubtitleResolvedPayload = {
  downloadId: string
  page: number
} & ResolvedSubtitle
