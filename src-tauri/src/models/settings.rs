//! Application settings persisted to settings.json

use crate::constants::{SPEED_LIMIT_MAX_KBPS, SPEED_LIMIT_MIN_KBPS};
use crate::utils::codec::VideoCodecPriority;
use serde::{Deserialize, Serialize};

/// Title replacement rule for filename sanitization.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TitleReplacement {
    /// Character or text to match for replacement.
    pub from: String,
    /// Replacement text. Use an empty string to delete the match.
    pub to: String,
    /// Whether this replacement rule is active.
    pub enabled: bool,
}

impl TitleReplacement {
    /// Creates a new title replacement rule.
    ///
    /// # Arguments
    ///
    /// * `from` - The character or text to match for replacement.
    /// * `to` - The replacement text. Use an empty string to delete the match.
    /// * `enabled` - Whether this rule is active.
    ///
    /// # Examples
    ///
    /// Why: doctests compile as separate crates, so bare/unqualified item names do not
    /// resolve — import via the lib crate name (this PR's doctest policy)
    /// ```
    /// use bilibili_downloader_gui_lib::models::settings::TitleReplacement;
    ///
    /// let rule = TitleReplacement::new(":", "_", true);
    /// assert_eq!(rule.from, ":");
    /// assert_eq!(rule.to, "_");
    /// assert!(rule.enabled);
    /// ```
    pub fn new(from: impl Into<String>, to: impl Into<String>, enabled: bool) -> Self {
        Self {
            from: from.into(),
            to: to.into(),
            enabled,
        }
    }
}

/// Default title replacement rules for Windows-incompatible characters.
///
/// Returns a predefined set of character replacement rules that handle
/// filename restrictions on Windows operating systems. These rules replace
/// characters that are invalid or problematic in Windows filenames.
///
/// # Characters Replaced
///
/// - `/` → `-` (forward slash to hyphen)
/// - `:` → `_` (colon to underscore)
/// - `*` → `x` (asterisk to letter x)
/// - `?` → `` (question mark deleted)
/// - `"` → `'` (double quote to single quote)
/// - `<` → `(` (less than to open paren)
/// - `>` → `)` (greater than to close paren)
/// - `|` → `-` (pipe to hyphen)
///
/// # Examples
///
/// Why: doctests compile as separate crates, so bare/unqualified item names do not
/// resolve — import via the lib crate name (this PR's doctest policy)
/// ```
/// use bilibili_downloader_gui_lib::models::settings::default_title_replacements;
///
/// let rules = default_title_replacements();
/// assert_eq!(rules.len(), 8);
/// assert!(rules.iter().all(|r| r.enabled));
/// ```
pub fn default_title_replacements() -> Vec<TitleReplacement> {
    vec![
        TitleReplacement::new("/", "-", true),
        TitleReplacement::new(":", "_", true),
        TitleReplacement::new("*", "x", true),
        TitleReplacement::new("?", "", true),
        TitleReplacement::new("\"", "'", true),
        TitleReplacement::new("<", "(", true),
        TitleReplacement::new(">", ")", true),
        TitleReplacement::new("|", "-", true),
    ]
}

/// Application settings persisted to settings.json.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub struct Settings {
    /// Directory path for downloaded videos.
    #[serde(rename = "dlOutputPath")]
    pub dl_output_path: Option<String>,
    /// Current application language.
    pub language: Language,
    /// Custom path for library dependencies (ffmpeg, etc.).
    ///
    /// Defaults to `app_data_dir()/lib/` if not specified. Allows users to
    /// store large dependencies on a different drive or location.
    #[serde(rename = "libPath")]
    pub lib_path: Option<String>,
    /// Whether the sidebar is expanded. Defaults to true.
    #[serde(rename = "sidebarExpanded")]
    pub sidebar_expanded: Option<bool>,
    /// Custom title replacement rules for filename sanitization.
    ///
    /// If not specified, backend uses default replacements.
    /// Maximum 20 rules allowed.
    #[serde(
        rename = "titleReplacements",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub title_replacements: Option<Vec<TitleReplacement>>,
    /// Whether to omit the part name in the default download filename when
    /// it matches the video title. Defaults to true.
    #[serde(
        rename = "omitDuplicatePartTitle",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub omit_duplicate_part_title: Option<bool>,
    #[serde(
        rename = "embedMetadata",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub embed_metadata: Option<bool>,
    #[serde(
        rename = "embedMetadataTitle",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub embed_metadata_title: Option<bool>,
    #[serde(
        rename = "embedMetadataArtist",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub embed_metadata_artist: Option<bool>,
    #[serde(
        rename = "embedMetadataCover",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub embed_metadata_cover: Option<bool>,
    /// Whether to show GitHub stars in the app bar. Defaults to true.
    #[serde(
        rename = "showGithubStars",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub show_github_stars: Option<bool>,
    /// Whether to open devtools on app startup (development mode only).
    /// Defaults to true if not specified.
    #[serde(
        rename = "openDevtoolsOnStartup",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub open_devtools_on_startup: Option<bool>,
    /// Base font size in pixels (12-20). Applied as root font-size for rem-based scaling.
    /// Defaults to 14 if not specified.
    #[serde(rename = "fontSize", default, skip_serializing_if = "Option::is_none")]
    pub font_size: Option<u8>,
    #[serde(
        rename = "fontFamily",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub font_family: Option<String>,
    /// Default trim mode for the MP4 trimming feature.
    /// Defaults to "copy" (stream copy) if not specified.
    #[serde(rename = "trimMode", default, skip_serializing_if = "Option::is_none")]
    pub trim_mode: Option<TrimMode>,
    /// Default output format for the audio extraction feature.
    /// Defaults to "mp3" if not specified.
    #[serde(
        rename = "audioFormat",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub audio_format: Option<AudioFormat>,
    /// Default output format for the GIF/WebM animation generator feature.
    /// Defaults to "gif" if not specified.
    #[serde(rename = "gifFormat", default, skip_serializing_if = "Option::is_none")]
    pub gif_format: Option<GifFormat>,
    /// Default rotation angle (clockwise degrees: 90/180/270) for the MP4
    /// rotation feature. Defaults to 90 if not specified.
    #[serde(
        rename = "rotationAngle",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub rotation_angle: Option<u16>,
    /// Default rotation mode for the MP4 rotation feature.
    /// Defaults to "copy" (metadata-only) if not specified.
    #[serde(
        rename = "rotationMode",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub rotation_mode: Option<RotationMode>,
    /// Default subtitle mode preselected for every video part on load.
    /// Defaults to "off" if not specified. The frontend maps soft/hard to
    /// an all-languages / Chinese-first language selection respectively.
    #[serde(
        rename = "defaultSubtitleMode",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub default_subtitle_mode: Option<DefaultSubtitleMode>,
    /// Ordered hard-sub language priority used when `defaultSubtitleMode`
    /// is "hard". Entries are fixed-list codes ("zh-Hans", "ja", …) or
    /// the "*" wildcard fallback. Defaults to simplified Chinese first
    /// with a wildcard fallback when absent.
    #[serde(
        rename = "defaultSubtitleHardLans",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub default_subtitle_hard_lans: Option<Vec<String>>,
    #[serde(
        rename = "defaultDanmaku",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub default_danmaku: Option<bool>,
    /// Whether to show download progress on the taskbar. Defaults to true.
    #[serde(
        rename = "showTaskbarProgress",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub show_taskbar_progress: Option<bool>,
    /// Whether to flash the taskbar button when downloads complete.
    /// Defaults to true.
    #[serde(
        rename = "flashTaskbarOnComplete",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub flash_taskbar_on_complete: Option<bool>,
    #[serde(
        rename = "notifyOnDownloadComplete",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub notify_on_download_complete: Option<bool>,
    #[serde(
        rename = "notifyOnError",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub notify_on_error: Option<bool>,
    #[serde(
        rename = "closeToTray",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub close_to_tray: Option<bool>,
    /// UI theme preference. Defaults to system preference if not set.
    #[serde(rename = "theme", default, skip_serializing_if = "Option::is_none")]
    pub theme: Option<UiTheme>,
    /// UI theme preset (base palette + brand color; "bilibili" default,
    /// "bilibili-blue", or a tweakcn preset id). Validated by the
    /// frontend against its preset list; unknown ids fall back to
    /// bilibili.
    #[serde(
        rename = "themePreset",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub theme_preset: Option<String>,
    /// Whether the AppBar shows the theme-preset palette button.
    /// Defaults to true.
    #[serde(
        rename = "showAppBarThemePreset",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub show_app_bar_theme_preset: Option<bool>,
    // Why: raw string passthrough with no backend validation — allowed values
    // are checked only frontend-side (src/features/settings/lib/toastPosition.ts),
    // same pattern as theme_preset; a typed enum would make an unknown stored
    // value fail whole-settings deserialization.
    #[serde(
        rename = "toastPosition",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub toast_position: Option<String>,
    /// Video codec priority preference. Defaults to AV1-first if not set.
    #[serde(
        rename = "videoCodecPriority",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub video_codec_priority: Option<VideoCodecPriority>,
    /// Number of parallel segment downloads (1, 2, 4, 6, or 8). Defaults to 8.
    #[serde(
        rename = "downloadParallelism",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub download_parallelism: Option<u8>,
    /// Whether to cap the aggregate download speed (issue #421). Defaults
    /// to false (unlimited).
    #[serde(
        rename = "downloadSpeedLimitEnabled",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub download_speed_limit_enabled: Option<bool>,
    /// Aggregate download speed cap in KB/s (issue #421). Only applied
    /// while `downloadSpeedLimitEnabled` is true. Decimal KB/s: the UI hint
    /// "1000 kb/s = 1 mb/s" matches the resolver's ×1000 conversion.
    /// Defaults to unlimited when absent.
    #[serde(
        rename = "downloadSpeedLimitKbps",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub download_speed_limit_kbps: Option<u32>,
    /// Maximum number of parts the frontend queue runner downloads
    /// simultaneously. Clamped to 1..=4 client-side (default 2); the
    /// backend only stores the value — enforcement lives in the queue
    /// runner.
    #[serde(
        rename = "maxConcurrentDownloads",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub max_concurrent_downloads: Option<u8>,
    /// Latest version string the user chose to skip via "Skip this version"
    /// (issue #599). The startup auto-check does not auto-open the update
    /// dialog when its latest version equals this value; manual checks
    /// ignore it. Never cleared — exact-equality matching makes stale values
    /// harmless (a newer release never matches).
    #[serde(
        rename = "skippedUpdateVersion",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub skipped_update_version: Option<String>,
    /// Whether the updater flow (auto-check, manual check, update dialog)
    /// runs in development builds. Developer option (default off);
    /// release builds always run the updater flow regardless of this flag.
    #[serde(
        rename = "enableDevUpdater",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub enable_dev_updater: Option<bool>,
    #[serde(
        rename = "firefoxPermissionResetDone",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub firefox_permission_reset_done: Option<bool>,
    /// Page path the app opens on launch (e.g. "/popular", "/search"), or
    /// "last" to reopen the page recorded in `last_opened_page`.
    /// Defaults to "/popular" when absent; the frontend validates it against
    /// its route table and falls back to "/popular" for unknown values.
    #[serde(
        rename = "startupPage",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub startup_page: Option<String>,
    #[serde(
        rename = "lastOpenedPage",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub last_opened_page: Option<String>,
    /// Entry paths of pages the user hid via the Settings page-visibility
    /// toggles (e.g. "/gif"). Required pages ("/search", "/downloads",
    /// "/settings") are never stored here — the frontend guards them; the
    /// backend only stores the list.
    #[serde(
        rename = "disabledPages",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub disabled_pages: Option<Vec<String>>,
}

/// Trim mode for the MP4 trimming feature.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TrimMode {
    /// Stream copy (-c copy), fast but keyframe-accurate only.
    #[default]
    Copy,
    /// Re-encode (libx264), slow but frame-accurate.
    Reencode,
}

/// Output format for the audio extraction feature.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum AudioFormat {
    /// MP3 (libmp3lame), `.mp3`.
    #[default]
    Mp3,
    /// AAC in MP4 container, `.m4a`.
    M4a,
}

/// Output format for the GIF/WebM animation generator feature.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum GifFormat {
    /// Animated GIF, `.gif`.
    #[default]
    Gif,
    /// Silent WebM (VP9), `.webm`.
    Webm,
}

/// Rotation mode for the MP4 rotation feature.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum RotationMode {
    /// Metadata-only rotation (`-display_rotation` + `-c copy`). Fast and
    /// lossless, but some players ignore the display matrix.
    #[default]
    Copy,
    /// Re-encode with `transpose` filter. Works in all players but slower
    /// and lossy.
    Reencode,
}

/// Default subtitle mode preselected when a video is loaded.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum DefaultSubtitleMode {
    /// No subtitles (legacy behavior).
    #[default]
    Off,
    /// Soft subs: embed every language as selectable tracks.
    Soft,
    /// Hard subs: burn the first available language from the configured
    /// priority list (simplified Chinese first by default).
    Hard,
}

/// UI theme preference for light/dark mode.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum UiTheme {
    /// Light theme (default).
    #[default]
    Light,
    /// Dark theme.
    Dark,
}

/// Supported UI languages.
///
/// Each variant maps to a locale file in `src/i18n/locales/`.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    /// English (default).
    #[default]
    En,
    /// Japanese.
    Ja,
    /// French.
    Fr,
    /// Spanish.
    Es,
    /// Simplified Chinese.
    Zh,
    /// Korean.
    Ko,
}

impl Settings {
    /// Resolves the segment download concurrency from settings.
    ///
    /// Returns the number of parallel segment downloads, ensuring:
    /// - Values are clamped to 1-8 range
    /// - Only even values are allowed (2, 4, 6, 8), except for 1 (single-threaded fallback)
    /// - Defaults to 8 if not specified
    ///
    /// # Arguments
    ///
    /// * `settings` - The application settings (optional)
    ///
    /// # Returns
    ///
    /// The resolved concurrency value (1, 2, 4, 6, or 8).
    ///
    /// # Examples
    ///
    /// ```ignore
    /// // Unit tests in `mod tests` below cover all clamping/rounding cases
    /// // (0→1, 1→1, 2→2, 3→4, 5→6, 7→8, 8→8, 9→8, None→8). This doctest
    /// // is intentionally ignored because `Settings::resolve_segment_concurrency`
    /// // is an associated function that cannot be invoked as a free function.
    /// assert_eq!(Settings::resolve_segment_concurrency(&None), 8);
    /// ```
    pub fn resolve_segment_concurrency(settings: &Option<Settings>) -> usize {
        // Why: default is 8 (raised above issue #491's originally proposed
        //   default of 1) because CDN pre-selection (#490) mitigates the
        //   instability that previously forced concurrency=1, making higher
        //   parallelism safe for most connections (issue #491).
        // Constraint: the allowed steps (1/2/4/6/8) must match the RadioGroup
        //   options in SettingsForm.tsx; any out-of-range or odd value is
        //   snapped to the nearest valid step in the match below.
        // Caution: high values (8/6) can trigger bilibili CDN throttling; on
        //   unstable links users should reduce to 4 or 2 (issue #491 risks).
        let val = settings
            .as_ref()
            .and_then(|s| s.download_parallelism)
            .unwrap_or(8);
        // Clamp to [1, 8] and snap to the nearest allowed step (1/2/4/6/8).
        match val {
            n if n <= 1 => 1,
            n if n <= 2 => 2,
            n if n <= 4 => 4,
            n if n <= 6 => 6,
            _ => 8,
        }
    }

    /// Resolves the theme preset the splash window should render.
    ///
    /// Returns the persisted `themePreset`, or `None` when none is stored
    /// (the frontend's bilibili default).
    pub fn splash_preset(settings: &Option<Settings>) -> Option<&str> {
        settings.as_ref().and_then(|s| s.theme_preset.as_deref())
    }

    pub fn close_to_tray_enabled(&self) -> bool {
        self.close_to_tray.unwrap_or(true)
    }

    /// Resolves the aggregate download speed limit (issue #421).
    ///
    /// Returns the cap in **bytes per second** for
    /// [`SpeedLimiter::set_bps`](crate::handlers::concurrency::SpeedLimiter::set_bps),
    /// or `0` when unlimited. Fail-open semantics mirror
    /// `resolve_segment_concurrency`: a disabled switch, a missing kbps
    /// value, or `None` settings all mean unlimited; a stored kbps outside
    /// `[SPEED_LIMIT_MIN_KBPS, SPEED_LIMIT_MAX_KBPS]` is clamped into
    /// range rather than rejected (hand-edited settings.json values must
    /// not break downloads).
    ///
    /// Why ×1000 (not ×1024): the settings UI hint reads
    /// "1000 kb/s = 1 mb/s" — the decimal convention the user typed is the
    /// one the limiter must enforce.
    pub fn resolve_download_speed_limit_bps(settings: &Option<Settings>) -> u64 {
        let Some(s) = settings.as_ref() else {
            return 0;
        };
        if !s.download_speed_limit_enabled.unwrap_or(false) {
            return 0;
        }
        // Enabled without a stored kbps (hand-edited file; the FE always
        // saves both fields in one patch) — treat as unlimited.
        let Some(kbps) = s.download_speed_limit_kbps else {
            return 0;
        };
        let kbps = kbps.clamp(SPEED_LIMIT_MIN_KBPS, SPEED_LIMIT_MAX_KBPS);
        u64::from(kbps) * 1000
    }

    // Why: the defaults are cover-only (master and cover on, title/artist
    // off): cover art makes downloads show up properly in players' libraries,
    // while the `title` tag stays off because VLC displays it in the window
    // title bar in place of the file name. The `?? …` defaults in
    // src/features/settings/ui/sections/DownloadSection.tsx mirror these.
    pub fn resolve_embed_metadata(settings: &Option<Settings>) -> EmbedMetadata {
        let enabled = settings
            .as_ref()
            .and_then(|s| s.embed_metadata)
            .unwrap_or(true);
        let item = |field: fn(&Settings) -> Option<bool>, default| {
            enabled && settings.as_ref().and_then(field).unwrap_or(default)
        };
        EmbedMetadata {
            enabled,
            title: item(|s| s.embed_metadata_title, false),
            artist: item(|s| s.embed_metadata_artist, false),
            cover: item(|s| s.embed_metadata_cover, true),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct EmbedMetadata {
    pub enabled: bool,
    pub title: bool,
    pub artist: bool,
    pub cover: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_resolve_segment_concurrency_default() {
        // None → 8
        assert_eq!(Settings::resolve_segment_concurrency(&None), 8);
    }

    #[test]
    fn test_resolve_embed_metadata_defaults_cover_only() {
        assert_eq!(
            Settings::resolve_embed_metadata(&None),
            EmbedMetadata {
                enabled: true,
                title: false,
                artist: false,
                cover: true,
            }
        );
        assert_eq!(
            Settings::resolve_embed_metadata(&Some(Settings::default())),
            EmbedMetadata {
                enabled: true,
                title: false,
                artist: false,
                cover: true,
            }
        );
    }

    #[test]
    fn test_resolve_embed_metadata_master_off_disables_items() {
        let s = Settings {
            embed_metadata: Some(false),
            embed_metadata_title: Some(true),
            embed_metadata_artist: Some(true),
            embed_metadata_cover: Some(true),
            ..Default::default()
        };
        assert_eq!(
            Settings::resolve_embed_metadata(&Some(s)),
            EmbedMetadata {
                enabled: false,
                title: false,
                artist: false,
                cover: false,
            }
        );
    }

    #[test]
    fn test_resolve_embed_metadata_per_item_switches() {
        let s = Settings {
            embed_metadata_title: Some(true),
            embed_metadata_cover: Some(false),
            ..Default::default()
        };
        let resolved = Settings::resolve_embed_metadata(&Some(s));
        assert!(resolved.enabled);
        assert!(resolved.title);
        assert!(!resolved.artist);
        assert!(!resolved.cover);
    }

    #[test]
    fn test_theme_preset_roundtrip() {
        let s: Settings = serde_json::from_str(
            r#"{"dlOutputPath": "/tmp/a", "language": "en", "themePreset": "catppuccin", "showAppBarThemePreset": false}"#,
        )
        .unwrap();
        assert_eq!(s.theme_preset.as_deref(), Some("catppuccin"));
        assert_eq!(s.show_app_bar_theme_preset, Some(false));
    }

    #[test]
    fn test_font_family_roundtrip() {
        let s: Settings = serde_json::from_str(
            r#"{"dlOutputPath": "/tmp/a", "language": "en", "fontFamily": "m-plus-1"}"#,
        )
        .unwrap();
        assert_eq!(s.font_family.as_deref(), Some("m-plus-1"));

        let json = serde_json::to_value(Settings::default()).unwrap();
        assert!(json.get("fontFamily").is_none());
    }

    #[test]
    fn test_toast_position_roundtrip() {
        let s: Settings = serde_json::from_str(
            r#"{"dlOutputPath": "/tmp/a", "language": "en", "toastPosition": "top-left"}"#,
        )
        .unwrap();
        assert_eq!(s.toast_position.as_deref(), Some("top-left"));

        let legacy: Settings =
            serde_json::from_str(r#"{"dlOutputPath": "/tmp/a", "language": "en"}"#).unwrap();
        assert_eq!(legacy.toast_position, None);
    }

    #[test]
    fn test_last_opened_page_roundtrip() {
        let s: Settings = serde_json::from_str(
            r#"{"dlOutputPath": "/tmp/a", "language": "en", "startupPage": "last", "lastOpenedPage": "/downloads"}"#,
        )
        .unwrap();
        assert_eq!(s.startup_page.as_deref(), Some("last"));
        assert_eq!(s.last_opened_page.as_deref(), Some("/downloads"));
        let json = serde_json::to_value(Settings::default()).unwrap();
        assert!(json.get("lastOpenedPage").is_none());
    }

    #[test]
    fn test_resolve_segment_concurrency_explicit_values() {
        // Test explicit even values
        let settings = Settings {
            download_parallelism: Some(2),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 2);

        let settings = Settings {
            download_parallelism: Some(4),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 4);

        let settings = Settings {
            download_parallelism: Some(6),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 6);

        let settings = Settings {
            download_parallelism: Some(8),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 8);
    }

    #[test]
    fn test_resolve_segment_concurrency_single_threaded() {
        // 1 is allowed (single-threaded fallback)
        let settings = Settings {
            download_parallelism: Some(1),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 1);
    }

    #[test]
    fn test_resolve_segment_concurrency_odd_values_round_up() {
        // Odd values should round up to next even
        let settings = Settings {
            download_parallelism: Some(3),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 4);

        let settings = Settings {
            download_parallelism: Some(5),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 6);

        let settings = Settings {
            download_parallelism: Some(7),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 8);
    }

    #[test]
    fn test_resolve_segment_concurrency_clamp_range() {
        // Values below 1 should clamp to 1
        let settings = Settings {
            download_parallelism: Some(0),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 1);

        // Values above 8 should clamp to 8
        let settings = Settings {
            download_parallelism: Some(10),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 8);

        let settings = Settings {
            download_parallelism: Some(100),
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 8);
    }

    #[test]
    fn test_resolve_segment_concurrency_none_value() {
        // None in settings → 8
        let settings = Settings {
            download_parallelism: None,
            ..Default::default()
        };
        assert_eq!(Settings::resolve_segment_concurrency(&Some(settings)), 8);
    }

    #[test]
    fn test_skipped_update_version_defaults_to_none_for_pre_existing_settings() {
        // Why: settings.json written before issue #599 lacks the key; serde
        //   `default` must deserialize it as None (no dialog regression).
        let s: Settings =
            serde_json::from_str(r#"{"dlOutputPath": "/tmp/a", "language": "en"}"#).unwrap();
        assert_eq!(s.skipped_update_version, None);
    }

    #[test]
    fn test_firefox_permission_reset_done_defaults_none_for_pre_existing_settings() {
        let s: Settings =
            serde_json::from_str(r#"{"dlOutputPath": "/tmp/a", "language": "en"}"#).unwrap();
        assert_eq!(s.firefox_permission_reset_done, None);
        let out = serde_json::to_value(&s).unwrap();
        assert!(out.get("firefoxPermissionResetDone").is_none(), "{out}");
    }

    #[test]
    fn test_disabled_pages_defaults_none_for_pre_existing_settings() {
        // Why: settings.json written before the page-visibility toggles
        //   lacks the key; serde `default` must deserialize it as None.
        let s: Settings =
            serde_json::from_str(r#"{"dlOutputPath": "/tmp/a", "language": "en"}"#).unwrap();
        assert_eq!(s.disabled_pages, None);
    }

    #[test]
    fn test_default_subtitle_mode_defaults_and_roundtrip() {
        // Why: settings.json written before the default subtitle option
        //   lacks the key; serde `default` must deserialize it as None
        //   (subtitles stay off, no behavior change for legacy users).
        let legacy: Settings =
            serde_json::from_str(r#"{"dlOutputPath": "/tmp/a", "language": "en"}"#).unwrap();
        assert_eq!(legacy.default_subtitle_mode, None);

        // serde camelCase roundtrip: the frontend sends "hard".
        let with_hard: Settings = serde_json::from_str(
            r#"{"dlOutputPath": "/tmp/a", "language": "en", "defaultSubtitleMode": "hard"}"#,
        )
        .unwrap();
        assert_eq!(
            with_hard.default_subtitle_mode,
            Some(DefaultSubtitleMode::Hard)
        );
        let json = serde_json::to_value(&with_hard).unwrap();
        assert_eq!(json["defaultSubtitleMode"], "hard");

        // Custom hard-sub priority list roundtrips in order.
        let with_lans: Settings = serde_json::from_str(
            r#"{"dlOutputPath": "/tmp/a", "language": "en",
                "defaultSubtitleMode": "hard",
                "defaultSubtitleHardLans": ["ja", "en", "*"]}"#,
        )
        .unwrap();
        assert_eq!(
            with_lans.default_subtitle_hard_lans,
            Some(vec!["ja".to_string(), "en".to_string(), "*".to_string()])
        );
        let json = serde_json::to_value(&with_lans).unwrap();
        assert_eq!(json["defaultSubtitleHardLans"][0], "ja");
    }

    #[test]
    fn test_default_danmaku_defaults_and_roundtrip() {
        let legacy: Settings =
            serde_json::from_str(r#"{"dlOutputPath": "/tmp/a", "language": "en"}"#).unwrap();
        assert_eq!(legacy.default_danmaku, None);
        assert!(serde_json::to_value(&legacy)
            .unwrap()
            .get("defaultDanmaku")
            .is_none());

        let on: Settings = serde_json::from_str(
            r#"{"dlOutputPath": "/tmp/a", "language": "en", "defaultDanmaku": true}"#,
        )
        .unwrap();
        assert_eq!(on.default_danmaku, Some(true));
        assert_eq!(serde_json::to_value(&on).unwrap()["defaultDanmaku"], true);
    }

    // ---- max_concurrent_downloads (serde only; FE enforces) ----

    #[test]
    fn test_max_concurrent_downloads_serde_round_trip() {
        // Present value deserializes; absent stays None (hand-edited or
        // pre-feature settings.json). `language` is the one non-Option
        // field, so every partial deserialize must carry it.
        let s: Settings = serde_json::from_value(serde_json::json!({
            "language": "ja",
            "maxConcurrentDownloads": 3
        }))
        .unwrap();
        assert_eq!(s.max_concurrent_downloads, Some(3));

        let s: Settings = serde_json::from_value(serde_json::json!({ "language": "ja" })).unwrap();
        assert_eq!(s.max_concurrent_downloads, None);

        // Round trip keeps the camelCase key and skips None.
        let out = serde_json::to_value(Settings {
            max_concurrent_downloads: Some(4),
            ..Default::default()
        })
        .unwrap();
        assert_eq!(out["maxConcurrentDownloads"], 4);
        let out = serde_json::to_value(Settings::default()).unwrap();
        assert!(out.get("maxConcurrentDownloads").is_none());
    }

    // ---- resolve_download_speed_limit_bps (issue #421) ----

    #[test]
    fn test_resolve_speed_limit_none_settings_and_disabled() {
        // No settings object → unlimited
        assert_eq!(Settings::resolve_download_speed_limit_bps(&None), 0);

        // Switch off (even with a stored kbps) → unlimited
        let settings = Settings {
            download_speed_limit_enabled: Some(false),
            download_speed_limit_kbps: Some(500),
            ..Default::default()
        };
        assert_eq!(
            Settings::resolve_download_speed_limit_bps(&Some(settings)),
            0
        );

        // Switch absent → unlimited
        let settings = Settings {
            download_speed_limit_kbps: Some(500),
            ..Default::default()
        };
        assert_eq!(
            Settings::resolve_download_speed_limit_bps(&Some(settings)),
            0
        );
    }

    #[test]
    fn test_resolve_speed_limit_enabled_converts_decimal_kbps() {
        let settings = Settings {
            download_speed_limit_enabled: Some(true),
            download_speed_limit_kbps: Some(500),
            ..Default::default()
        };
        // Why ×1000: the UI hint "1000 kb/s = 1 mb/s" commits to the
        // decimal convention — 500 KB/s must be 500_000 B/s.
        assert_eq!(
            Settings::resolve_download_speed_limit_bps(&Some(settings)),
            500_000
        );
    }

    #[test]
    fn test_resolve_speed_limit_enabled_without_kbps_is_unlimited() {
        // Hand-edited settings.json can enable the switch without a stored
        // kbps; fail open to unlimited instead of guessing a cap.
        let settings = Settings {
            download_speed_limit_enabled: Some(true),
            download_speed_limit_kbps: None,
            ..Default::default()
        };
        assert_eq!(
            Settings::resolve_download_speed_limit_bps(&Some(settings)),
            0
        );
    }

    #[test]
    fn test_resolve_speed_limit_clamps_out_of_range() {
        let settings = Settings {
            download_speed_limit_enabled: Some(true),
            // 0 and 1 KB/s are below the 100 KB/s floor (chunk pacing
            // sleeps would approach the stall-detection window).
            download_speed_limit_kbps: Some(1),
            ..Default::default()
        };
        assert_eq!(
            Settings::resolve_download_speed_limit_bps(&Some(settings)),
            u64::from(SPEED_LIMIT_MIN_KBPS) * 1000
        );

        let settings = Settings {
            download_speed_limit_enabled: Some(true),
            download_speed_limit_kbps: Some(999_999_999),
            ..Default::default()
        };
        assert_eq!(
            Settings::resolve_download_speed_limit_bps(&Some(settings)),
            u64::from(SPEED_LIMIT_MAX_KBPS) * 1000
        );
    }

    #[test]
    fn test_splash_preset_returns_the_persisted_preset() {
        let settings = Settings {
            theme_preset: Some("claude".to_string()),
            ..Default::default()
        };
        assert_eq!(Settings::splash_preset(&Some(settings)), Some("claude"));

        // The bilibili default is a real value here; splash_url filters it.
        let settings = Settings {
            theme_preset: Some("bilibili".to_string()),
            ..Default::default()
        };
        assert_eq!(Settings::splash_preset(&Some(settings)), Some("bilibili"));

        assert_eq!(Settings::splash_preset(&Some(Settings::default())), None);
        assert_eq!(Settings::splash_preset(&None), None);
    }

    #[test]
    fn test_speed_limit_fields_default_none_for_pre_existing_settings() {
        // Why: settings.json written before issue #421 lacks both keys;
        // serde `default` must deserialize them as None (unlimited).
        let s: Settings =
            serde_json::from_str(r#"{"dlOutputPath": "/tmp/a", "language": "en"}"#).unwrap();
        assert_eq!(s.download_speed_limit_enabled, None);
        assert_eq!(s.download_speed_limit_kbps, None);
    }

    #[test]
    fn test_close_to_tray_serde_and_default() {
        let off: Settings = serde_json::from_value(serde_json::json!({
            "language": "en",
            "closeToTray": false
        }))
        .unwrap();
        assert!(!off.close_to_tray_enabled());

        let absent: Settings =
            serde_json::from_value(serde_json::json!({ "language": "en" })).unwrap();
        assert!(absent.close_to_tray_enabled());

        let out = serde_json::to_value(Settings {
            close_to_tray: Some(false),
            ..Default::default()
        })
        .unwrap();
        assert_eq!(out["closeToTray"], false);
        let out = serde_json::to_value(Settings::default()).unwrap();
        assert!(out.get("closeToTray").is_none());
    }

    #[test]
    fn test_notify_fields_serde_and_default() {
        let off: Settings = serde_json::from_value(serde_json::json!({
            "language": "en",
            "notifyOnDownloadComplete": false,
            "notifyOnError": false
        }))
        .unwrap();
        assert_eq!(off.notify_on_download_complete, Some(false));
        assert_eq!(off.notify_on_error, Some(false));

        let absent: Settings =
            serde_json::from_value(serde_json::json!({ "language": "en" })).unwrap();
        assert_eq!(absent.notify_on_download_complete, None);
        assert_eq!(absent.notify_on_error, None);

        let out = serde_json::to_value(Settings {
            notify_on_download_complete: Some(false),
            notify_on_error: Some(false),
            ..Default::default()
        })
        .unwrap();
        assert_eq!(out["notifyOnDownloadComplete"], false);
        assert_eq!(out["notifyOnError"], false);
        let out = serde_json::to_value(Settings::default()).unwrap();
        assert!(out.get("notifyOnDownloadComplete").is_none());
        assert!(out.get("notifyOnError").is_none());
    }
}
