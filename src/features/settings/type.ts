import type { FontFamily } from '@/features/settings/lib/fonts'
import type { TweakcnPresetId } from '@/features/settings/themePresets'
import type { ToastPosition } from 'react-toastify'

/**
 * Title replacement rule for filename sanitization.
 *
 * Defines a single character or text replacement rule
 * that can be enabled or disabled by the user.
 */
export interface TitleReplacement {
  /** Character or text to replace */
  from: string
  /** Replacement text (empty string to delete) */
  to: string
  /** Whether this rule is active */
  enabled: boolean
}

/**
 * Application settings structure.
 *
 * Persisted to the backend as JSON via Tauri commands.
 */
export interface Settings {
  /** Directory path for downloaded videos */
  dlOutputPath: string
  /** Current application language */
  language: SupportedLang
  /**
   * Custom path for library dependencies (ffmpeg, etc.).
   *
   * If not specified, defaults to `app_data_dir()/lib/`.
   * This allows users to store large dependencies like ffmpeg on
   * a different drive or location with more storage space.
   */
  libPath?: string
  /**
   * Custom title replacement rules for filename sanitization.
   *
   * If not specified, backend uses default replacements.
   * Maximum 20 rules allowed.
   */
  titleReplacements?: TitleReplacement[]
  /**
   * Whether to omit the part name in the default download filename when it
   * matches the video title (trim-exact comparison of sanitized strings).
   * Defaults to true if not specified.
   */
  omitDuplicatePartTitle?: boolean
  embedMetadata?: boolean
  embedMetadataTitle?: boolean
  embedMetadataArtist?: boolean
  embedMetadataCover?: boolean
  /**
   * Whether to show GitHub stars in the app bar.
   *
   * Defaults to true if not specified.
   */
  showGithubStars?: boolean
  /**
   * Whether to open devtools on app startup (development mode only).
   *
   * Defaults to true if not specified.
   */
  openDevtoolsOnStartup?: boolean
  /**
   * Whether the sidebar is expanded.
   *
   * Defaults to true if not specified.
   */
  sidebarExpanded?: boolean
  /**
   * Base font size in pixels (12-20).
   *
   * Applied as root font-size for rem-based scaling.
   * Defaults to 14 if not specified.
   */
  fontSize?: FontSizePreset
  /**
   * Default trim mode for the MP4 trimming feature.
   * Defaults to 'copy' if not specified.
   */
  trimMode?: TrimMode
  /**
   * Default output format for the audio extraction feature.
   * Defaults to 'mp3' if not specified.
   */
  audioFormat?: AudioFormat
  /**
   * Default output format for the GIF/WebM animation generator feature.
   * Defaults to 'gif' if not specified.
   */
  gifFormat?: GifFormat
  /**
   * Default rotation angle for the MP4 rotation feature.
   * Defaults to 90 if not specified.
   */
  rotationAngle?: RotationAngle
  /**
   * Default rotation mode for the MP4 rotation feature.
   * Defaults to 'copy' if not specified.
   */
  rotationMode?: RotationMode
  /**
   * Default subtitle mode preselected for every part when a video loads.
   * Defaults to 'off' if not specified.
   */
  defaultSubtitleMode?: DefaultSubtitleMode
  /**
   * Ordered hard-sub language priority (fixed-list codes plus '*' as the
   * all-other-languages fallback), used only when defaultSubtitleMode is
   * 'hard'. Defaults to simplified Chinese first with a wildcard fallback
   * if not specified.
   */
  defaultSubtitleHardLans?: string[]
  defaultDanmaku?: boolean
  /**
   * UI theme: 'light' or 'dark'.
   * Persisted to settings.json via Tauri backend.
   * Defaults to 'light' if not set.
   */
  theme?: Theme
  /**
   * Theme preset applied to the whole UI. Persisted to settings.json via
   * the Tauri backend. Defaults to 'bilibili'.
   */
  themePreset?: ThemePreset
  fontFamily?: FontFamily
  /**
   * Whether the AppBar shows the theme-preset palette button.
   * Defaults to true.
   */
  showAppBarThemePreset?: boolean
  toastPosition?: ToastPosition
  /**
   * Whether to show download progress on the taskbar.
   * Defaults to true if not specified.
   */
  showTaskbarProgress?: boolean
  /**
   * Whether to flash the taskbar button when downloads complete.
   * Defaults to true if not specified.
   */
  flashTaskbarOnComplete?: boolean
  notifyOnDownloadComplete?: boolean
  notifyOnError?: boolean
  /** Defaults to true if not specified. */
  closeToTray?: boolean
  /**
   * Video codec priority preference.
   * Defaults to 'av1First' if not specified.
   */
  videoCodecPriority?: VideoCodecPriority
  /**
   * Number of parallel segment downloads (1, 2, 4, 6, or 8).
   * Defaults to 8 if not specified.
   */
  downloadParallelism?: number
  /**
   * Maximum number of parts downloaded simultaneously by the queue
   * runner. Clamped to 1..4 by the runner; the initial value must stay 2
   * to match the runner's fallback for absent settings.
   */
  maxConcurrentDownloads?: number
  /**
   * Whether to cap the aggregate download speed (issue #421).
   * Applies live to running downloads (per app instance).
   * Defaults to false if not specified.
   */
  downloadSpeedLimitEnabled?: boolean
  /**
   * Aggregate download speed cap in KB/s while
   * `downloadSpeedLimitEnabled` is true (issue #421).
   * Decimal units: 1000 kb/s = 1 mb/s.
   * Constraint: clamped to [100, 10_000_000] by the backend resolver
   * (SPEED_LIMIT_MIN_KBPS / SPEED_LIMIT_MAX_KBPS in constants.rs).
   */
  downloadSpeedLimitKbps?: number
  /**
   * Latest version string the user chose to skip via "Skip this version"
   * in the update dialog (issue #599).
   *
   * The startup auto-check does not auto-open the dialog when the latest
   * version equals this value; manual checks (Settings) ignore it.
   * Defaults to undefined (nothing skipped).
   */
  skippedUpdateVersion?: string
  /**
   * Whether the updater flow (auto-check, manual check, update dialog)
   * runs in development builds. Developer option — defaults to false.
   * Release builds always run the updater flow regardless of this flag.
   */
  enableDevUpdater?: boolean
  // Note: backend-managed one-shot marker (macOS Firefox TCC reset in
  // src-tauri/src/handlers/cookie.rs) — the frontend never reads or writes it;
  // kept only so this interface mirrors the Rust `Settings` / settings.json
  firefoxPermissionResetDone?: boolean
  /**
   * Page path opened at startup (e.g. '/popular', '/search'), or 'last' to
   * reopen the page recorded in `lastOpenedPage`. Defaults to '/popular';
   * unknown values fall back to '/popular' at redirect time.
   */
  startupPage?: string
  lastOpenedPage?: string
  /**
   * Entry paths of pages hidden by the user via the Settings
   * page-visibility toggles (page registry keys, e.g. '/gif'). Required
   * pages ('/search', '/downloads', '/settings') are never listed — the
   * frontend guards them. Defaults to empty (all pages visible).
   */
  disabledPages?: string[]
}

/**
 * Partial settings update for the `patch_settings` command (issue #563).
 *
 * Only the fields present here are changed; the backend merges the patch
 * into the latest on-disk settings, so fields saved by another app instance
 * are never overwritten. Always send just the changed fields — never a
 * whole-settings object.
 */
export type SettingsPatch = Partial<Settings>

/**
 * Font size preset in pixels, applied as root font-size.
 * All rem-based Tailwind utilities scale proportionally.
 */
export type FontSizePreset = 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20

/**
 * UI theme preference.
 * - light: Light theme
 * - dark: Dark theme
 */
export type Theme = 'light' | 'dark'

/**
 * Theme preset for the whole UI (base palette + brand color).
 * - bilibili: bilibili pink (default; carries no data-theme-preset
 *   attribute)
 * - bilibili-blue: bilibili blue brand tokens
 * - others: tweakcn presets (see themePresets.ts)
 */
export type ThemePreset = 'bilibili' | 'bilibili-blue' | TweakcnPresetId

/**
 * Trim mode for MP4 trimming.
 * - copy: Stream copy, fast but keyframe-accurate only
 * - reencode: Re-encode, slow but frame-accurate
 */
export type TrimMode = 'copy' | 'reencode'

/**
 * Output format for audio extraction.
 * - mp3: MP3 (libmp3lame)
 * - m4a: AAC in MP4 container
 */
export type AudioFormat = 'mp3' | 'm4a'

/**
 * Output format for the GIF/WebM animation generator.
 * - gif: 256-color animated GIF
 * - webm: Silent WebM (VP9)
 */
export type GifFormat = 'gif' | 'webm'

/**
 * Rotation angle for MP4 rotation (clockwise degrees).
 * - 90: Rotate clockwise 90° (right)
 * - 180: Rotate 180° (upside-down)
 * - 270: Rotate clockwise 270° (left, counter-clockwise 90°)
 */
export type RotationAngle = 90 | 180 | 270

/**
 * Rotation mode for MP4 rotation.
 * - copy: Metadata-only rotation, fast but some players ignore it
 * - reencode: Re-encode with transpose filter, works in all players
 */
export type RotationMode = 'copy' | 'reencode'

/**
 * Default subtitle mode preselected when a video is loaded.
 * - off: no subtitles
 * - soft: embed every language as selectable tracks
 * - hard: burn the highest-priority configured language
 */
export type DefaultSubtitleMode = 'off' | 'soft' | 'hard'

/**
 * Video codec priority preference.
 * - av1First: Prefer AV1, fallback to HEVC, then AVC (default - best compression)
 * - hevcFirst: Prefer HEVC, fallback to AVC (balance)
 * - avcOnly: Prefer AVC only (best compatibility)
 */
export type VideoCodecPriority = 'av1First' | 'hevcFirst' | 'avcOnly'

/**
 * Supported language codes for the application.
 */
export type SupportedLang = 'en' | 'ja' | 'fr' | 'es' | 'zh' | 'ko'

/**
 * Language definition with ID and display label.
 */
export type Language = {
  /** Localized display name of the language */
  label: string
  /** Language code (e.g., 'en', 'ja') */
  id: SupportedLang
}
