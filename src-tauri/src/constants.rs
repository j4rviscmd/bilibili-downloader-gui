//! Application Constants
//!
//! This module defines constant values used throughout the application,
//! particularly for HTTP requests to Bilibili APIs.

/// User-Agent header value for HTTP requests to Bilibili.
///
/// This mimics a common browser user-agent to ensure proper API access.
pub const USER_AGENT: &str = concat!(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ",
    "AppleWebKit/537.36 (KHTML, like Gecko) ",
    "Chrome/120.0.0.0 Safari/537.36",
);

/// Referer header value for HTTP requests to Bilibili.
///
/// Required by Bilibili's API for request validation.
pub const REFERER: &str = "https://www.bilibili.com";

/// Bilibili web-API origin used by every API fetcher (see `BiliApi`).
pub const API_BASE: &str = "https://api.bilibili.com";

// Note: bilibili's documented per-cid danmaku endpoint, equivalent to the
// api.bilibili.com/x/v1/dm/list.so API (references/bilibili-api-docs/docs/danmaku/danmaku_xml.md)
pub const DANMAKU_XML_BASE: &str = "https://comment.bilibili.com";

/// `fnval` bitmap for playurl requests — "all available DASH streams"
/// (issue #584).
///
/// Bits: DASH (16) | HDR (64) | 4K (128) | Dolby Audio (256) | Dolby Vision
/// (512) | 8K (1024) | AV1 (2048) = 4048. The previous 2064 (DASH+AV1 only)
/// omitted the HDR/4K/Dolby/8K bits, so VIP accounts never received those
/// renditions in the DASH manifest.
pub const PLAYURL_FNVAL: i32 = 16 | 64 | 128 | 256 | 512 | 1024 | 2048;

/// Quality hint sent with playurl (127 = 8K, top of the ladder).
///
/// DASH responses include every fnval-matching rendition regardless of qn;
/// this value mainly steers durl-format fallbacks toward the highest quality.
pub const PLAYURL_QN: i32 = 127;

/// Minimum download speed threshold in bytes per second.
///
/// If the download speed is below this threshold for the configured interval,
/// the connection will be rotated to attempt getting a faster CDN node.
pub const MIN_SPEED_THRESHOLD: u64 = 1024 * 1024; // 1MB/s

/// Speed check interval in seconds.
///
/// Time between consecutive speed checks during download.
pub const SPEED_CHECK_INTERVAL_SECS: u64 = 3;

/// Per-chunk stall timeout in seconds for segmented downloads.
///
/// Wraps each `resp.chunk().await` so a connection that stops delivering
/// data entirely is detected in bounded time and routed through the
/// same-CDN resume / CDN-rotation recovery path — instead of hanging until
/// the 120s whole-request timeout. A chunk arriving at even heavy-throttled
/// speeds (a few KiB/s) resets this window, so only a fully stalled stream
/// trips it.
pub const SEGMENT_STALL_TIMEOUT_SECS: u64 = 10;

/// Minimum accepted download speed limit, in KB/s (issue #421).
///
/// Why 100: the limiter paces by delaying chunk reads, so one chunk's
/// pacing sleep is `chunk_len / limit` (64 KiB / 100 KB/s ≈ 0.66 s).
/// Below this floor a single sleep grows toward the 10 s
/// SEGMENT_STALL_TIMEOUT_SECS window and kernel/hyper buffers can drain
/// deep enough for CDN write-idle resets to churn connections. 100 KB/s
/// keeps every sleep sub-second and the buffers shallow by construction.
pub const SPEED_LIMIT_MIN_KBPS: u32 = 100;

/// Maximum accepted download speed limit, in KB/s (issue #421).
///
/// Sanity ceiling (10 GB/s) rather than a meaningful network bound; the
/// resolver clamps hand-edited settings.json values into range.
pub const SPEED_LIMIT_MAX_KBPS: u32 = 10_000_000;

/// Maximum number of CDN rotation loops.
///
/// Limits the number of times CDN nodes are rotated when slow speeds
/// are detected. Max is (number of CDN URLs) × MAX_CDN_LOOPS.
pub const MAX_CDN_LOOPS: u8 = 3;

/// Timeout in seconds for the ffmpeg functional validation probe.
///
/// The validation runs a tiny AAC encode to confirm the binary is not
/// partially corrupted. A generous timeout covers low-spec machines
/// where process spawn + codec init is slower; a hung ffmpeg (a symptom
/// of corruption) is treated as validation failure.
pub const FFMPEG_VALIDATION_TIMEOUT_SECS: u64 = 60;

/// Minimum byte threshold for media files.
///
/// Any downloaded media file smaller than this is treated as invalid
/// (likely an error page or API response instead of actual media).
/// This threshold catches cases where CDN/URL issues cause downloads
/// to return HTML/XML error pages masquerading as media files.
pub const MIN_MEDIA_BYTES: u64 = 1024; // 1 KiB

/// Bytes to stream per CDN probe request (issue #533).
///
/// The probe measures real download throughput (bytes / elapsed), so it must
/// pull a meaningful payload instead of a single byte. 4 MiB completes in
/// ~0.4s on a fast CDN and keeps slow nodes (< ~820 KB/s) cut off by the
/// timeout, which naturally ranks them as failed (sent to the tail).
/// The probe response is discarded — reuse in the first download segment
/// was considered and skipped (complexity vs. benefit).
pub const CDN_PROBE_BYTES: u64 = 4 * 1024 * 1024; // 4 MiB

/// Timeout in seconds for CDN probe requests.
///
/// Each CDN probe (a `Range: bytes=0-{CDN_PROBE_BYTES-1}` GET that streams
/// the body to measure throughput) must complete within this window.
/// A node that cannot deliver `CDN_PROBE_BYTES` in this window is slower
/// than ~820 KB/s — below `MIN_SPEED_THRESHOLD` — so failing the probe and
/// ranking it last is the desired outcome, not a false negative.
pub const CDN_PROBE_TIMEOUT_SECS: u64 = 5;

// Caution: Do not raise above 2 without re-validating empirically. Parallel
//   Range requests have been observed to destabilize Bilibili's CDN — the same
//   root cause that pins segment concurrency to 1 in downloads.rs.
// Note: Tuned as part of CDN pre-selection (issue #490) to halve probe wall-time
//   for multi-CDN lists while staying within the CDN's parallel-request budget.
/// Maximum concurrent CDN probes.
///
/// Bounds parallelism during CDN selection. Bilibili's CDN is known to
/// be unstable with aggressive parallel Range requests (see
/// `downloads.rs` segment concurrency fixed to 1), so this stays low (2)
/// — enough to halve probe wall-time for multi-CDN lists without risking
/// rate-limiting or instability.
pub const CDN_PROBE_CONCURRENCY: usize = 2;
