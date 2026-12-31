//! FFmpeg Binary Management
//!
//! This module handles ffmpeg installation, validation, and video/audio merging.
//! It downloads platform-specific ffmpeg binaries and provides functionality
//! to merge separate video and audio streams into a single MP4 file.

use crate::constants::FFMPEG_VALIDATION_TIMEOUT_SECS;
use crate::emits::Emits;
use crate::utils::downloads::download_url;
use crate::utils::paths::{get_ffmpeg_path, get_ffmpeg_root_path};
use anyhow::Result;
use sha2::{Digest, Sha256};
use std::fs::File;
use std::time::Duration;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Stdio,
};
use tauri::{AppHandle, Manager, Runtime};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command as AsyncCommand;
use tokio::time::timeout;
use tokio_util::sync::CancellationToken;

/// Options for embedding subtitles during video merging.
///
/// Used by [`merge_avs`] to specify subtitle file path, language code,
/// and display title for each subtitle track.
#[derive(Debug, Clone, PartialEq)]
pub struct SubtitleMergeOptions {
    /// Absolute path to the subtitle file (e.g., `.srt` or `.ass`).
    pub path: PathBuf,
    /// ISO 639-2 language code (e.g., `"eng"`, `"jpn"`, `"chi"`).
    pub language: String,
    /// Human-readable track title displayed in media players (e.g., `"English"`).
    pub title: String,
}

/// Specifies how subtitles should be merged into the output video.
///
/// This enum controls the subtitle handling strategy during the ffmpeg merge
/// process performed by [`merge_avs`].
#[derive(Debug, Clone, PartialEq)]
pub enum MergeMode {
    /// No subtitles; merges video and audio streams only (equivalent to [`merge_av`]).
    None,
    /// Soft subtitles: embeds subtitle tracks into the container without re-encoding.
    ///
    /// Viewers can toggle subtitle visibility during playback.
    /// Multiple subtitle tracks are supported.
    SoftSub(Vec<SubtitleMergeOptions>),
    /// Hard subtitles: burns subtitles into the video frame via re-encoding.
    ///
    /// Subtitles are always visible and cannot be toggled off.
    /// Uses `libx264` with `fast` preset for encoding.
    HardSub(SubtitleMergeOptions),
    Danmaku {
        subtitles: Box<MergeMode>,
        ass: PathBuf,
    },
}

impl MergeMode {
    pub fn base(&self) -> &MergeMode {
        match self {
            MergeMode::Danmaku { subtitles, .. } => subtitles.base(),
            mode => mode,
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct FileTags {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub cover_path: Option<PathBuf>,
}

/// Validates whether ffmpeg is properly installed and functional.
///
/// This function checks if:
/// 1. The ffmpeg root directory exists
/// 2. The ffmpeg binary exists
/// 3. The ffmpeg binary can be executed (via `--help` command)
///
/// If validation fails, it removes the ffmpeg directory to allow clean reinstallation.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing application paths
///
/// # Returns
///
/// Returns `true` if ffmpeg is valid and executable, `false` otherwise.
pub async fn validate_ffmpeg(app: &AppHandle) -> bool {
    log::info!("[BE] validate_ffmpeg: checking ffmpeg installation");
    validate_ffmpeg_in_dir(&get_ffmpeg_root_path(app)).await
}

/// Path-injected split of [`validate_ffmpeg`] (test seam, issue #646): runs
/// the same root/bin/probe checks against an explicit ffmpeg root so tests
/// never touch the real-home lib dir. The bin path derives from the root via
/// [`build_ffmpeg_bin_path`] — for the production anchors this equals
/// `get_ffmpeg_path(app)` (the equivalence `move_ffmpeg` already relies on).
async fn validate_ffmpeg_in_dir(ffmpeg_root: &Path) -> bool {
    let ffmpeg_path = build_ffmpeg_bin_path(ffmpeg_root);
    if !ffmpeg_root.exists() {
        log::info!("[BE] validate_ffmpeg: ffmpeg root directory not found");
        return false;
    }
    if !ffmpeg_path.exists() {
        log::warn!("[BE] validate_ffmpeg: ffmpeg binary not found, cleaning up");
        cleanup_ffmpeg_dir(ffmpeg_root);
        return false;
    }

    if !validate_command(&ffmpeg_path).await {
        log::warn!("[BE] validate_ffmpeg: ffmpeg binary validation failed, cleaning up");
        cleanup_ffmpeg_dir(ffmpeg_root);
        return false;
    }

    log::info!("[BE] validate_ffmpeg: ffmpeg is valid");
    true
}

/// Removes the ffmpeg root directory or file if it exists.
fn cleanup_ffmpeg_dir(ffmpeg_root: &Path) {
    if ffmpeg_root.is_dir() {
        let _ = fs::remove_dir_all(ffmpeg_root);
    } else if ffmpeg_root.is_file() {
        let _ = fs::remove_file(ffmpeg_root);
    }
}

/// Downloads and installs the ffmpeg binary for the current platform.
///
/// This function:
/// 1. Creates the ffmpeg directory if needed
/// 2. Downloads the pinned native Windows, macOS, or Linux binary
/// 3. Verifies its checksum and extracts the archive
/// 4. Sets execute permissions (Unix only)
/// 5. Cleans up the downloaded archive
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing application paths
///
/// # Returns
///
/// Returns `Ok(true)` on successful installation and `Ok(false)` if the platform
/// is not supported. Exhausting the available sources returns their errors.
///
/// # Errors
///
/// Returns an error if:
/// - Directory creation fails
/// - All sources fail download, checksum, extraction, or functional validation
/// - Archive extraction fails
/// - Permission setting fails (Unix)
pub async fn install_ffmpeg(app: &AppHandle) -> Result<bool> {
    log::info!("[BE] install_ffmpeg: starting ffmpeg installation");

    let root = get_ffmpeg_root_path(app);
    let bundled = app.path().resource_dir()?.join("ffmpeg");
    if install_bundled_ffmpeg(&bundled, &root).await? {
        return Ok(true);
    }

    // Get segment concurrency from settings
    let settings = crate::handlers::settings::get_settings(app).await.ok();
    let segment_concurrency =
        crate::models::settings::Settings::resolve_segment_concurrency(&settings);

    let sources = download_sources(std::env::consts::OS, std::env::consts::ARCH)?;
    if sources.is_empty() {
        return Ok(false);
    }
    install_from_sources(app, &root, &sources, segment_concurrency).await
}

#[derive(Debug)]
struct FfmpegSource {
    url: String,
    filename: String,
    sha256: String,
}

/// Both endpoints serve the same pinned, checksummed artifact for the native platform.
fn download_sources(os: &str, arch: &str) -> Result<Vec<FfmpegSource>> {
    let platform = match (os, arch) {
        ("windows", "x86_64") => "win32-x64",
        ("macos", "aarch64") => "darwin-arm64",
        ("macos", "x86_64") => "darwin-x64",
        ("linux", "x86_64") => "linux-x64",
        ("linux", "aarch64") => "linux-arm64",
        _ => return Ok(Vec::new()),
    };
    let manifest: serde_json::Value =
        serde_json::from_str(include_str!("../../ffmpeg-binaries.json"))?;
    let asset = &manifest["artifacts"][platform];
    let field = |value: &serde_json::Value| -> Result<String> {
        value
            .as_str()
            .map(str::to_owned)
            .ok_or_else(|| anyhow::anyhow!("Invalid FFmpeg manifest"))
    };
    let filename = field(&asset["filename"])?;
    let version = field(&manifest["version"])?;
    let sha256 = field(&asset["sha256"])?;
    ["upstream", "mirror"]
        .into_iter()
        .map(|endpoint| {
            Ok(FfmpegSource {
                url: format!("{}/{}/{}", field(&manifest[endpoint])?, version, filename),
                filename: filename.clone(),
                sha256: sha256.clone(),
            })
        })
        .collect()
}

/// Probe the actual asset, including redirects, before entering the downloader's
/// longer retry loop. Each failed source is logged; exhaustion is an error.
async fn install_from_sources<R: Runtime>(
    app: &tauri::AppHandle<R>,
    root: &Path,
    sources: &[FfmpegSource],
    concurrency: usize,
) -> Result<bool> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(5))
        .build()?;
    let mut failures = Vec::new();
    for source in sources {
        let probe = client
            .get(&source.url)
            .header(reqwest::header::RANGE, "bytes=0-0")
            .send()
            .await;
        let probe = probe.and_then(reqwest::Response::error_for_status);
        if let Err(error) = probe {
            log::warn!("[BE] FFmpeg source unavailable {}: {}", source.url, error);
            failures.push(format!("{}: {}", source.url, error));
            continue;
        }
        log::info!("[BE] Installing FFmpeg from {}", source.url);
        match install_ffmpeg_in_dir(
            app,
            root,
            &source.url,
            &source.filename,
            concurrency,
            &source.sha256,
        )
        .await
        {
            Ok(true) => return Ok(true),
            result => {
                let failure = format!("{}: {:?}", source.url, result);
                log::warn!("[BE] FFmpeg source failed; trying next source: {}", failure);
                failures.push(failure);
                cleanup_ffmpeg_dir(root);
            }
        }
    }
    anyhow::bail!(
        "All FFmpeg download sources failed: {}",
        failures.join("; ")
    )
}

/// The offline ZIP ships an extracted FFmpeg tree alongside the executable.
/// Copy it into the normal library so later application updates keep using it.
async fn install_bundled_ffmpeg(bundled: &Path, root: &Path) -> Result<bool> {
    if !bundled.exists() {
        return Ok(false);
    }
    if !validate_command(&build_ffmpeg_bin_path(bundled)).await {
        anyhow::bail!("Bundled FFmpeg failed validation: {}", bundled.display());
    }
    fs::create_dir_all(root)?;
    copy_dir_recursive(bundled, root)?;
    if !validate_ffmpeg_in_dir(root).await {
        anyhow::bail!("Bundled FFmpeg copy failed validation");
    }
    log::info!("[BE] Installed bundled FFmpeg without downloading");
    Ok(true)
}

/// Path-injected split of [`install_ffmpeg`] (test seam, issue #646): runs
/// the download→unpack→chmod→validate flow against an explicit ffmpeg root
/// and archive URL/filename so tests can serve the archive from wiremock and
/// land everything in a tempdir. Bin paths derive from the root via
/// [`build_ffmpeg_bin_path`] (equals `get_ffmpeg_path(app)` for production
/// anchors, the equivalence `move_ffmpeg` already relies on).
async fn install_ffmpeg_in_dir<R: Runtime>(
    app: &tauri::AppHandle<R>,
    ffmpeg_root: &Path,
    url: &str,
    filename: &str,
    segment_concurrency: usize,
    expected_sha256: &str,
) -> Result<bool> {
    // Create ffmpeg_root if it doesn't exist
    if !ffmpeg_root.exists() {
        fs::create_dir_all(ffmpeg_root)
            .map_err(|e| anyhow::anyhow!("Failed to create ffmpeg directory: {}", e))?;
    }

    let archive_path = ffmpeg_root.join(filename);
    if let Err(error) = download_url(
        app,
        url.to_string(),
        None,
        archive_path.clone(),
        None,
        true,
        // Why: a fixed download_id lets the splash window filter the "progress"
        // event and render a download progress bar during ffmpeg install.
        Some("ffmpeg-install".to_string()),
        None,
        true, // emit progress so the splash can show a download progress bar
        segment_concurrency,
        // Throwaway health scope: the ffmpeg archive comes from GitHub/npmmirror
        // hosts, which are outside the bilivideo.com substitution domain, so
        // sharing state would be meaningless here.
        std::sync::Arc::new(crate::utils::cdn_selector::HostHealth::new()),
    )
    .await
    {
        anyhow::bail!("FFmpeg download failed from {}: {}", url, error);
    }

    let mut file = File::open(&archive_path)?;
    let mut digest = Sha256::new();
    std::io::copy(&mut file, &mut digest)?;
    drop(file);
    if format!("{:x}", digest.finalize()) != expected_sha256 {
        anyhow::bail!("FFmpeg checksum mismatch for {}", filename);
    }

    let is_unpacked = unpack_archive(&archive_path, ffmpeg_root).await?;
    if !is_unpacked {
        return Ok(false);
    }

    // Remove archive file after successful extraction
    let _ = fs::remove_file(&archive_path);

    let ffmpeg_bin = build_ffmpeg_bin_path(ffmpeg_root);

    // Grant execute permission on Unix (macOS and Linux)
    #[cfg(unix)]
    {
        let Some(ffmpeg_path_str) = ffmpeg_bin.to_str() else {
            return Err(anyhow::anyhow!("Invalid ffmpeg path"));
        };
        let res = std::process::Command::new("chmod")
            .arg("+x")
            .arg(ffmpeg_path_str)
            .output()
            .map_err(|e| anyhow::anyhow!("Failed to set execute permission: {}", e))?;
        if !res.status.success() {
            return Ok(false);
        }
    }

    // Functional validation: confirm the freshly installed binary can
    // actually encode audio. A download/extract that produced a
    // partially corrupted binary would otherwise be accepted and only
    // surface later as broken merges (issue #440). On failure, remove
    // the corrupt tree so the next launch re-downloads from scratch.
    if !validate_command(&ffmpeg_bin).await {
        log::warn!("[BE] install_ffmpeg: post-install validation failed, removing ffmpeg");
        let _ = fs::remove_dir_all(ffmpeg_root);
        return Ok(false);
    }

    log::info!("[BE] install_ffmpeg: installed and validated successfully");
    Ok(true)
}

/// Extracts an archive file to a destination directory.
///
/// Supports .tar.xz and .zip formats. For ZIP files, it handles nested
/// directory structures and skips directory entries.
///
/// # Arguments
///
/// * `archive_path` - Path to the archive file
/// * `dest` - Destination directory for extracted files
///
/// # Returns
///
/// Returns `Ok(true)` on successful extraction, `Ok(false)` if the format
/// is unsupported.
///
/// # Errors
///
/// Returns an error if extraction or file I/O fails.
async fn unpack_archive(archive_path: &Path, dest: &Path) -> Result<bool> {
    let ext = archive_path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or_default();

    let fname = archive_path
        .file_name()
        .and_then(|os| os.to_str())
        .unwrap_or_default();

    if fname.ends_with(".tar.xz") {
        let tar = xz2::read::XzDecoder::new(File::open(archive_path)?);
        let mut archive = tar::Archive::new(tar);
        archive.unpack(dest)?;
    } else if ext == "gz" {
        let mut decoder = flate2::read::GzDecoder::new(File::open(archive_path)?);
        let bin = build_ffmpeg_bin_path(dest);
        fs::create_dir_all(
            bin.parent()
                .ok_or_else(|| anyhow::anyhow!("Invalid FFmpeg path"))?,
        )?;
        std::io::copy(&mut decoder, &mut File::create(bin)?)?;
    } else if ext == "zip" {
        let file = File::open(archive_path)?;
        let mut archive = zip::ZipArchive::new(file)?;

        // Create output directory if it doesn't exist
        if !dest.exists() {
            std::fs::create_dir_all(dest)?;
        }

        // Extract each file from the archive
        for i in 0..archive.len() {
            let mut file = archive.by_index(i)?;
            let relative = file.enclosed_name().ok_or_else(|| {
                // zip v9: name() is fallible; use raw bytes for the error message
                anyhow::anyhow!(
                    "Unsafe ZIP entry: {}",
                    String::from_utf8_lossy(file.name_raw())
                )
            })?;
            let outpath = dest.join(relative);

            // Skip directories
            // Why: is_dir() replaces the pre-v9 name().ends_with('/') check, since v9's name() is fallible and is_dir() reads the raw name bytes instead (src-tauri/Cargo.toml: zip = "9")
            if file.is_dir() {
                continue;
            }

            // Extract file
            if let Some(p) = outpath.parent() {
                if !p.exists() {
                    std::fs::create_dir_all(p)?;
                }
            }

            let mut outfile = File::create(outpath)?;
            std::io::copy(&mut file, &mut outfile)?;
        }
    } else {
        // anyhow::bail!("Unsupported archive format: {}", fname);
        return Ok(false);
    }

    Ok(true)
}

/// Builds the ffmpeg binary path for the current platform.
///
/// # Arguments
///
/// * `base_path` - The root directory containing ffmpeg
///
/// # Returns
///
/// Returns the full path to the ffmpeg binary (with .exe extension on Windows).
fn build_ffmpeg_bin_path(base_path: &Path) -> PathBuf {
    let mut path = if cfg!(target_os = "windows") {
        base_path
            .join("ffmpeg-master-latest-win64-gpl")
            .join("bin")
            .join("ffmpeg")
    } else if cfg!(target_os = "linux") {
        base_path
            .join("ffmpeg-master-latest-linux64-gpl")
            .join("bin")
            .join("ffmpeg")
    } else {
        base_path.join("ffmpeg")
    };
    if cfg!(target_os = "windows") {
        path.set_extension("exe");
    }
    path
}

/// Validates that the ffmpeg binary is functionally intact.
///
/// Runs a tiny AAC encode driven by a built-in `lavfi` source
/// (`anullsrc`) so no external test file is needed. This is stronger
/// than a `--help` probe, which only confirms the binary can start: a
/// partially corrupted build whose codec pipeline is broken can still
/// answer `--help` but silently produce truncated/broken merges (see
/// issue #440). A successful encode exit proves the AAC codec works.
///
/// On Windows, this function prevents console window creation during validation.
///
/// The probe is bounded by [`FFMPEG_VALIDATION_TIMEOUT_SECS`]; a hung
/// ffmpeg (another corruption symptom) is treated as failure.
///
/// # Arguments
///
/// * `path` - Path to the ffmpeg binary to validate
///
/// # Returns
///
/// Returns `true` if the binary exists and the test encode succeeds
/// within the timeout.
async fn validate_command(path: &Path) -> bool {
    if !path.exists() {
        return false;
    }

    log::info!("[BE] validate_command: running functional AAC encode probe");

    let mut cmd = AsyncCommand::new(path);
    // Ensure the probe child is reaped on timeout. Without this, a hung
    // (corrupted) ffmpeg would be orphaned when the timeout future drops,
    // which on Windows can also block the subsequent remove_dir_all.
    cmd.kill_on_drop(true);
    cmd.args([
        "-hide_banner",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=44100:cl=stereo",
        "-t",
        "0.05",
        "-c:a",
        "aac",
        "-f",
        "null",
        "-",
    ]);
    cmd.stdout(Stdio::null());
    cmd.stderr(Stdio::null());

    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    match timeout(
        Duration::from_secs(FFMPEG_VALIDATION_TIMEOUT_SECS),
        cmd.status(),
    )
    .await
    {
        Ok(Ok(status)) if status.success() => true,
        Ok(Ok(status)) => {
            log::warn!("[BE] validate_command: probe failed, exit={:?}", status);
            false
        }
        Ok(Err(e)) => {
            log::warn!("[BE] validate_command: probe spawn error: {}", e);
            false
        }
        Err(_) => {
            log::warn!(
                "[BE] validate_command: probe timed out after {}s",
                FFMPEG_VALIDATION_TIMEOUT_SECS
            );
            false
        }
    }
}

/// Moves ffmpeg from one location to another with validation.
///
/// This function:
/// 1. Creates the target directory if needed
/// 2. Copies the entire ffmpeg directory to the new location
/// 3. Validates the copied ffmpeg binary
/// 4. Removes the old directory on successful validation
/// 5. Cleans up the new directory on validation failure
///
/// **Always overwrites** the target if ffmpeg exists there.
///
/// # Arguments
///
/// * `from_path` - Current ffmpeg root directory path
/// * `to_path` - New ffmpeg root directory path
///
/// # Returns
///
/// Returns `Ok(())` on successful move and validation.
///
/// # Errors
///
/// Returns an error if:
/// - Source ffmpeg doesn't exist or is invalid
/// - Directory creation fails
/// - Copy operation fails
/// - Validation fails (new path is cleaned up)
pub async fn move_ffmpeg(from_path: PathBuf, to_path: PathBuf) -> Result<(), String> {
    // Validate source ffmpeg
    if !from_path.exists() {
        return Err(format!(
            "Source ffmpeg directory does not exist: {:?}",
            from_path
        ));
    }

    let ffmpeg_bin = build_ffmpeg_bin_path(&from_path);

    if !ffmpeg_bin.exists() {
        return Err(format!("Source ffmpeg binary not found: {:?}", ffmpeg_bin));
    }

    if !validate_command(&ffmpeg_bin).await {
        return Err(format!(
            "Source ffmpeg binary is not valid: {:?}",
            ffmpeg_bin
        ));
    }

    // Create target directory (remove existing if present)
    if to_path.exists() {
        fs::remove_dir_all(&to_path)
            .map_err(|e| format!("Failed to remove existing target directory: {}", e))?;
    }
    fs::create_dir_all(&to_path)
        .map_err(|e| format!("Failed to create target directory: {}", e))?;

    // Copy entire directory recursively
    copy_dir_recursive(&from_path, &to_path)
        .map_err(|e| format!("Failed to copy ffmpeg directory: {}", e))?;

    // Validate the copied ffmpeg
    let new_ffmpeg_bin = build_ffmpeg_bin_path(&to_path);

    if !validate_command(&new_ffmpeg_bin).await {
        // Validation failed - clean up the new directory
        let _ = fs::remove_dir_all(&to_path);
        return Err(format!(
            "Copied ffmpeg binary validation failed: {:?}",
            new_ffmpeg_bin
        ));
    }

    // Remove old directory on success
    fs::remove_dir_all(&from_path)
        .map_err(|e| format!("Failed to remove old ffmpeg directory: {}", e))?;

    Ok(())
}

/// Recursively copies a directory to another location.
///
/// # Arguments
///
/// * `from` - Source directory path
/// * `to` - Target directory path
///
/// # Returns
///
/// Returns `Ok(())` on successful copy.
///
/// # Errors
///
/// Returns an error if file/directory operations fail.
fn copy_dir_recursive(from: &Path, to: &Path) -> std::io::Result<()> {
    if from.is_dir() {
        // Why create_dir_all up front: dest directories used to be
        // created lazily per entry, so a source whose FIRST directory
        // entry is a root-level file failed fs::copy with ENOENT (the
        // dest parent never existed). readdir order is unsorted on
        // ext4, which surfaced this as a deterministic CI failure on
        // runners where the root file hashed before the subdirectory.
        fs::create_dir_all(to)?;
        for entry in fs::read_dir(from)? {
            let entry = entry?;
            let from_path = entry.path();
            let to_path = to.join(entry.file_name());

            if from_path.is_dir() {
                fs::create_dir_all(&to_path)?;
                copy_dir_recursive(&from_path, &to_path)?;
            } else {
                fs::copy(&from_path, &to_path)?;
            }
        }
    }
    Ok(())
}

/// Merges separate video and audio files into a single MP4 file.
///
/// Delegates to [`merge_avs`] with [`MergeMode::None`].
/// See [`merge_avs`] for detailed documentation on arguments, return values, and errors.
pub async fn merge_av(
    app: &AppHandle,
    video_path: &std::path::Path,
    audio_path: &std::path::Path,
    output_path: &std::path::Path,
    download_id: Option<String>,
    duration_ms: Option<u64>,
    tags: Option<FileTags>,
) -> Result<(), String> {
    merge_avs(
        app,
        video_path,
        Some(audio_path),
        output_path,
        download_id,
        duration_ms,
        MergeMode::None,
        None,
        tags,
    )
    .await
}

/// Audio codec strategy used when merging.
///
/// `Copy` is tried first (`-c:a copy`) for a fast, lossless mux; `Aac`
/// (`-c:a aac`) is the fallback re-encode used only when stream copy fails —
/// e.g. a future non-AAC source that cannot live in an MP4 container. bilibili's
/// standard DASH audio is always AAC today, so copy succeeds in practice.
enum AudioCodec {
    Copy,
    Aac,
}

impl AudioCodec {
    /// Returns the ffmpeg codec name passed after `-c:a`.
    fn as_str(&self) -> &'static str {
        match self {
            AudioCodec::Copy => "copy",
            AudioCodec::Aac => "aac",
        }
    }
}

fn split_danmaku(mode: &MergeMode) -> Result<(Option<String>, &MergeMode), String> {
    match mode {
        MergeMode::Danmaku { subtitles, ass } => {
            Ok((Some(subtitles_filter(ass)?), subtitles.base()))
        }
        mode => Ok((None, mode)),
    }
}

fn subtitles_filter(path: &Path) -> Result<String, String> {
    let escaped = path
        .to_str()
        .ok_or_else(|| "Invalid path".to_string())?
        .replace('\\', "\\\\")
        .replace(':', "\\:")
        .replace('\'', "'\\\\\\''");
    Ok(format!("subtitles='{escaped}'"))
}

fn video_filter_args(filter: String, audio: Option<&str>) -> Vec<String> {
    let mut args = vec![
        "-vf".to_string(),
        filter,
        "-c:v".to_string(),
        "libx264".to_string(),
        "-preset".to_string(),
        "fast".to_string(),
    ];
    if let Some(audio) = audio {
        args.extend(["-c:a".to_string(), audio.to_string()]);
    }
    args
}

/// Builds ffmpeg merge arguments for the given subtitle mode and audio codec.
///
/// The audio codec is parameterized so a single builder serves both the
/// stream-copy attempt and the AAC re-encode fallback — only the `-c:a` value
/// differs; everything else (inputs, mappings, metadata, video codec) is
/// identical for a given [`MergeMode`].
///
/// `audio_path: None` builds a video-only invocation (silent sources,
/// issue #446): a single input, no `-c:a`, and mappings without `1:a`.
///
/// `tags` adds global `-metadata` entries and, when it carries a cover path,
/// the cover as the last input mapped to an attached-picture stream.
fn build_merge_args(
    video_path: &str,
    audio_path: Option<&str>,
    output_path: &str,
    subtitle_mode: &MergeMode,
    audio_codec: AudioCodec,
    tags: Option<&FileTags>,
) -> Result<Vec<String>, String> {
    let to_str_err = || "Invalid path".to_string();

    // Video-only (silent source) invocations never carry an audio input or
    // `-c:a`, so the copy→AAC codec distinction collapses — reuse the copy
    // shape for both attempts in that case.
    let Some(audio_path) = audio_path else {
        return build_video_only_args(video_path, output_path, subtitle_mode, tags);
    };
    let audio = audio_codec.as_str();
    let (danmaku_filter, subtitle_mode) = split_danmaku(subtitle_mode)?;

    let mut args: Vec<String> = vec![
        "-i".to_string(),
        video_path.to_string(),
        "-i".to_string(),
        audio_path.to_string(),
    ];
    let mut maps = vec!["0:v".to_string(), "1:a".to_string()];
    let mut stream_meta = Vec::new();
    let mut always_map = false;

    let codecs: Vec<String> = match subtitle_mode {
        MergeMode::None => match danmaku_filter {
            Some(filter) => video_filter_args(filter, Some(audio)),
            None => ["-c:v", "copy", "-c:a", audio]
                .iter()
                .map(|s| s.to_string())
                .collect(),
        },
        MergeMode::SoftSub(subtitles) => {
            always_map = true;
            for (i, sub) in subtitles.iter().enumerate() {
                let sub_str = sub.path.to_str().ok_or_else(to_str_err)?;
                args.push("-i".to_string());
                args.push(sub_str.to_string());
                maps.push(format!("{}:0", i + 2));

                stream_meta.push(format!("-metadata:s:s:{i}"));
                stream_meta.push(format!("language={}", sub.language));
                stream_meta.push(format!("-metadata:s:s:{i}"));
                stream_meta.push(format!("title={}", sub.title));
            }

            match danmaku_filter {
                Some(filter) => {
                    let mut codecs = video_filter_args(filter, Some(audio));
                    codecs.extend(["-c:s".to_string(), "mov_text".to_string()]);
                    codecs
                }
                None => ["-c:v", "copy", "-c:a", audio, "-c:s", "mov_text"]
                    .iter()
                    .map(|s| s.to_string())
                    .collect(),
            }
        }
        MergeMode::HardSub(subtitle) => {
            let hard = subtitles_filter(&subtitle.path)?;
            let filter = match danmaku_filter {
                Some(danmaku) => format!("{danmaku},{hard}"),
                None => hard,
            };
            video_filter_args(filter, Some(audio))
        }
        MergeMode::Danmaku { .. } => unreachable!("danmaku wrappers are unwrapped above"),
    };

    attach_tags(
        &mut args,
        &maps,
        always_map,
        &stream_meta,
        codecs,
        output_path,
        tags,
    )?;

    Ok(args)
}

/// Builds the video-only ffmpeg invocation (silent source, issue #446).
///
/// Single input, `-c:v copy` (except HardSub which must re-encode), no
/// `-c:a`, subtitle mappings shifted by one input.
fn build_video_only_args(
    video_path: &str,
    output_path: &str,
    subtitle_mode: &MergeMode,
    tags: Option<&FileTags>,
) -> Result<Vec<String>, String> {
    let to_str_err = || "Invalid path".to_string();
    let mut args: Vec<String> = vec!["-i".to_string(), video_path.to_string()];
    let mut maps = vec!["0:v".to_string()];
    let mut stream_meta = Vec::new();
    let mut always_map = false;
    let (danmaku_filter, subtitle_mode) = split_danmaku(subtitle_mode)?;

    let codecs: Vec<String> = match subtitle_mode {
        MergeMode::None => match danmaku_filter {
            Some(filter) => video_filter_args(filter, None),
            None => ["-c:v", "copy"].iter().map(|s| s.to_string()).collect(),
        },
        MergeMode::SoftSub(subtitles) => {
            always_map = true;
            for (i, sub) in subtitles.iter().enumerate() {
                let sub_str = sub.path.to_str().ok_or_else(to_str_err)?;
                args.push("-i".to_string());
                args.push(sub_str.to_string());

                // Subtitle inputs start at index 1 (no audio input).
                maps.push(format!("{}:0", i + 1));
                stream_meta.push(format!("-metadata:s:s:{i}"));
                stream_meta.push(format!("language={}", sub.language));
                stream_meta.push(format!("-metadata:s:s:{i}"));
                stream_meta.push(format!("title={}", sub.title));
            }

            match danmaku_filter {
                Some(filter) => {
                    let mut codecs = video_filter_args(filter, None);
                    codecs.extend(["-c:s".to_string(), "mov_text".to_string()]);
                    codecs
                }
                None => ["-c:v", "copy", "-c:s", "mov_text"]
                    .iter()
                    .map(|s| s.to_string())
                    .collect(),
            }
        }
        MergeMode::HardSub(subtitle) => {
            let hard = subtitles_filter(&subtitle.path)?;
            let filter = match danmaku_filter {
                Some(danmaku) => format!("{danmaku},{hard}"),
                None => hard,
            };
            video_filter_args(filter, None)
        }
        MergeMode::Danmaku { .. } => unreachable!("danmaku wrappers are unwrapped above"),
    };

    attach_tags(
        &mut args,
        &maps,
        always_map,
        &stream_meta,
        codecs,
        output_path,
        tags,
    )?;

    Ok(args)
}

/// Appends the tail shared by both builders: the optional cover input with
/// explicit stream maps, per-stream metadata, codecs, the attached-picture
/// stream, global tags and the progress/output options.
///
/// `args` holds only `-i <input>` pairs on entry and `codecs` uses the
/// generic `-c:v` / `-vf` flags. With a cover the video flags are narrowed to
/// the first video stream (`-c:v:0` / `-filter:v:0`) so the attached picture
/// is neither re-encoded nor filtered.
#[allow(clippy::too_many_arguments)]
fn attach_tags(
    args: &mut Vec<String>,
    maps: &[String],
    always_map: bool,
    stream_meta: &[String],
    mut codecs: Vec<String>,
    output_path: &str,
    tags: Option<&FileTags>,
) -> Result<(), String> {
    let cover = tags
        .and_then(|t| t.cover_path.as_deref())
        .map(|path| {
            path.to_str()
                .map(|cover| (args.len() / 2, cover))
                .ok_or_else(|| "Invalid path".to_string())
        })
        .transpose()?;
    let has_cover = cover.is_some();

    if let Some((_, cover_path)) = cover {
        args.push("-i".to_string());
        args.push(cover_path.to_string());
    }
    if has_cover || always_map {
        for stream in maps {
            args.push("-map".to_string());
            args.push(stream.clone());
        }
        if let Some((cover_index, _)) = cover {
            args.push("-map".to_string());
            args.push(format!("{cover_index}:v"));
        }
    }
    args.extend_from_slice(stream_meta);
    if has_cover {
        for flag in &mut codecs {
            *flag = match flag.as_str() {
                "-c:v" => "-c:v:0".to_string(),
                "-vf" => "-filter:v:0".to_string(),
                _ => continue,
            };
        }
    }
    args.extend(codecs);
    if has_cover {
        args.extend(
            ["-c:v:1", "copy", "-disposition:v:1", "attached_pic"]
                .iter()
                .map(|s| s.to_string()),
        );
    }
    args.extend(tag_args(tags));
    args.extend(
        ["-progress", "pipe:1", "-y", output_path]
            .iter()
            .map(|s| s.to_string()),
    );
    Ok(())
}

/// `-metadata title=…` / `-metadata artist=…` for the tags that are set.
fn tag_args(tags: Option<&FileTags>) -> Vec<String> {
    let Some(tags) = tags else {
        return Vec::new();
    };
    [("title", &tags.title), ("artist", &tags.artist)]
        .into_iter()
        .filter_map(|(key, value)| {
            value
                .as_deref()
                .map(|value| ["-metadata".to_string(), format!("{key}={value}")])
        })
        .flatten()
        .collect()
}

/// Merges video, audio, and optional subtitles into a single MP4 file.
///
/// This is an extended version of [`merge_av`] that supports subtitle handling
/// based on the specified [`MergeMode`]:
///
/// - **None**: Merges video and audio only (identical to [`merge_av`]).
///   Video stream is copied without re-encoding; audio is first tried with
///   stream copy, falling back to AAC re-encoding if needed.
/// - **SoftSub**: Embeds subtitle tracks into the container (`mov_text` codec).
///   Viewers can toggle subtitles on/off during playback. Supports multiple tracks.
///   Audio uses copy-first with AAC fallback.
/// - **HardSub**: Burns subtitles into the video frame using the `subtitles` filter.
///   Requires re-encoding via `libx264` with `fast` preset. Audio uses copy-first
///   with AAC fallback.
///
/// Progress events are emitted to the frontend during the merge process.
///
/// # Arguments
///
/// * `app` - Tauri application handle for event emission
/// * `video_path` - Path to the video file (.m4s)
/// * `audio_path` - Path to the audio file (.m4s)
/// * `output_path` - Path for the merged output file (.mp4)
/// * `download_id` - Optional download ID for progress tracking
/// * `duration_ms` - Optional video duration in milliseconds for accurate progress
/// * `subtitle_mode` - Controls how subtitles are handled during the merge
/// * `tags` - Title/artist tags and cover art embedded in the output (none when `None`)
///
/// # Returns
///
/// Returns `Ok(())` on successful merge.
///
/// # Errors
///
/// Returns an error if:
/// - File paths contain invalid UTF-8
/// - Subtitle file paths are invalid (when using SoftSub or HardSub mode)
/// - ffmpeg execution fails
/// - ffmpeg returns a non-zero exit code for both copy and re-encode attempts
#[allow(clippy::too_many_arguments)]
pub async fn merge_avs(
    app: &AppHandle,
    video_path: &std::path::Path,
    audio_path: Option<&std::path::Path>,
    output_path: &std::path::Path,
    download_id: Option<String>,
    duration_ms: Option<u64>,
    subtitle_mode: MergeMode,
    cancel_token: Option<CancellationToken>,
    tags: Option<FileTags>,
) -> Result<(), String> {
    merge_avs_with_ffmpeg(
        &get_ffmpeg_path(app),
        app,
        video_path,
        audio_path,
        output_path,
        download_id,
        duration_ms,
        subtitle_mode,
        cancel_token,
        tags.as_ref(),
    )
    .await
}

/// Path-injected split of [`merge_avs`] (test seam, issue #646): runs the
/// same copy → AAC-fallback flow against an explicit ffmpeg binary so tests
/// drive it with a fake script in a tempdir, mirroring
/// [`extract_audio_with_ffmpeg`].
// Why generic over R: tests pass `tauri::test::mock_app().handle()`
// (`AppHandle<MockRuntime>`), which only type-checks against a generic
// Runtime param (same rationale as extract_audio_with_ffmpeg).
#[allow(clippy::too_many_arguments)]
pub(crate) async fn merge_avs_with_ffmpeg<R: Runtime>(
    ffmpeg_path: &Path,
    app: &tauri::AppHandle<R>,
    video_path: &std::path::Path,
    audio_path: Option<&std::path::Path>,
    output_path: &std::path::Path,
    download_id: Option<String>,
    duration_ms: Option<u64>,
    subtitle_mode: MergeMode,
    cancel_token: Option<CancellationToken>,
    tags: Option<&FileTags>,
) -> Result<(), String> {
    log::info!(
        "[BE] merge_avs: starting merge download_id={:?}, output={:?}, subtitle_mode={:?}, audio={:?}, title={:?}, artist={:?}, cover={:?}",
        download_id,
        output_path,
        subtitle_mode,
        audio_path,
        tags.and_then(|t| t.title.as_deref()),
        tags.and_then(|t| t.artist.as_deref()),
        tags.and_then(|t| t.cover_path.as_deref()),
    );
    let filename = output_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("output");

    let emits = Emits::new(
        app.clone(),
        download_id.clone().unwrap_or(filename.to_string()),
        Some(100 * 1024 * 1024),
    );
    let _ = emits.set_stage("merge").await;

    let to_str_err = || "Invalid path".to_string();
    let video_str = video_path.to_str().ok_or_else(to_str_err)?;
    let audio_str = audio_path
        .map(|p| p.to_str().ok_or_else(to_str_err))
        .transpose()?;
    let output_str = output_path.to_str().ok_or_else(to_str_err)?;

    // Post-download integrity check for the video m4s: separates a corrupted
    // download from a bad merge when triaging user-reported broken files,
    // and keeps the corrupt copy for offline inspection. Runs concurrently
    // with the merge (demux-only, -c copy -f null) and is reaped before
    // this function returns: awaited on success/failure paths — the caller
    // deletes the temp m4s right after the merge, and a check that
    // outlives its input logs a false failure and cannot save the corrupt
    // copy — but aborted when the merge is cancelled (kill_on_drop kills
    // the child), since a cancelled download discards its temp inputs and
    // a hung probe must not delay the cancellation or hold the download
    // permit.
    let integrity_check = {
        let ffmpeg_path_chk = ffmpeg_path.to_path_buf();
        let video_str_chk = video_str.to_string();
        let video_path_chk = video_path.to_path_buf();
        let download_id_chk = download_id.clone();

        tokio::spawn(async move {
            let mut cmd = AsyncCommand::new(&ffmpeg_path_chk);
            cmd.args([
                "-v",
                "error",
                "-i",
                &video_str_chk,
                "-map",
                "0:v",
                "-c",
                "copy",
                "-f",
                "null",
                "-",
            ]);
            // Why: without CREATE_NO_WINDOW this integrity probe pops
            // up a console window on every DASH download's merge start
            // in release builds (the GUI parent has no console, so
            // Windows allocates a new conhost for the console-subsystem
            // ffmpeg.exe).
            #[cfg(target_os = "windows")]
            {
                // Note: 0x0800_0000 is the Win32 CREATE_NO_WINDOW value
                // from CreateProcess's dwCreationFlags (Microsoft Learn,
                // Process Creation Flags).
                const CREATE_NO_WINDOW: u32 = 0x0800_0000;
                cmd.creation_flags(CREATE_NO_WINDOW);
            }
            cmd.kill_on_drop(true);
            let out = cmd.output().await;
            if let Ok(out) = out {
                let stderr = String::from_utf8_lossy(&out.stderr);
                log::info!(
                    "[BE] video integrity check: download_id={:?} success={}",
                    download_id_chk,
                    out.status.success()
                );
                if !out.status.success() || !stderr.trim().is_empty() {
                    let saved = video_path_chk.with_extension("m4s.corrupt");
                    match std::fs::copy(&video_path_chk, &saved) {
                        Ok(_) => log::warn!(
                            "[BE] video integrity check: corrupt download detected, download_id={:?}, saved copy to {:?}. stderr: {}",
                            download_id_chk,
                            saved,
                            stderr.chars().take(400).collect::<String>()
                        ),
                        Err(e) => log::warn!(
                            "[BE] video integrity check: failed to save corrupt copy: {e}"
                        ),
                    }
                }
            }
        })
    };

    let result: Result<(), String> = async {
        // Try audio stream copy first; fall back to AAC re-encoding on failure.
        // For video-only (silent source) merges the copy/AAC distinction does not
        // exist — build_merge_args already returned the single-shot invocation.
        let copy_args = build_merge_args(
            video_str,
            audio_str,
            output_str,
            &subtitle_mode,
            AudioCodec::Copy,
            tags,
        )?;
        let copy_result = run_merge_ffmpeg(
            ffmpeg_path,
            &copy_args,
            output_path,
            duration_ms,
            &emits,
            &cancel_token,
        )
        .await;

        if copy_result.is_ok() {
            log::info!("[BE] merge_avs: audio copy succeeded");
            return Ok(());
        }

        // Video-only failure is final: there is no AAC fallback shape to try.
        if audio_str.is_none() {
            return Err(copy_result.unwrap_err());
        }

        // Cancellation must propagate immediately — it is a user action, not a
        // transcode failure, and must NOT trigger the AAC re-encode fallback.
        if matches!(
            copy_result.as_ref().err().map(String::as_str),
            Some("ERR::CANCELLED")
        ) {
            return Err(copy_result.unwrap_err());
        }

        // Audio copy failed (non-cancel): reset the progress baseline so the
        // frontend's monotonic clamp tracks the re-encode from 0% instead of
        // sitting at the copy attempt's peak, then fall back to AAC re-encoding.
        log::info!("[BE] merge_avs: audio copy failed, falling back to AAC re-encoding");
        emits.update_progress(0);
        let _ = emits.set_stage("merge-fallback").await;

        let reencode_args = build_merge_args(
            video_str,
            audio_str,
            output_str,
            &subtitle_mode,
            AudioCodec::Aac,
            tags,
        )?;
        match run_merge_ffmpeg(
            ffmpeg_path,
            &reencode_args,
            output_path,
            duration_ms,
            &emits,
            &cancel_token,
        )
        .await
        {
            Ok(()) => {
                log::info!("[BE] merge_avs: AAC re-encoding succeeded");
                Ok(())
            }
            Err(e) => Err(e),
        }
    }
    .await;
    if result.as_ref().err().map(String::as_str) == Some("ERR::CANCELLED") {
        integrity_check.abort();
    } else {
        let _ = integrity_check.await;
    }
    if result.is_ok() {
        let _ = emits.set_stage("complete").await;
        emits.complete().await;
    }
    result
}

/// Runs ffmpeg with the given args for merge operations.
///
/// Handles progress parsing, cancellation, and stderr collection.
async fn run_merge_ffmpeg<R: Runtime>(
    ffmpeg_path: &Path,
    args: &[String],
    output_path: &Path,
    duration_ms: Option<u64>,
    emits: &Emits<R>,
    cancel_token: &Option<CancellationToken>,
) -> Result<(), String> {
    let mut cmd = AsyncCommand::new(ffmpeg_path);
    cmd.args(args);

    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn ffmpeg: {e}"))?;

    let stdout = child.stdout.take().ok_or("Failed to capture stdout")?;
    let stderr = child.stderr.take().ok_or("Failed to capture stderr")?;

    let reader = BufReader::new(stdout);
    let mut lines = reader.lines();

    let mut stderr_reader = BufReader::new(stderr);
    let mut stderr_lines = String::new();
    let stderr_task = tokio::spawn(async move {
        let mut line = String::new();
        while stderr_reader.read_line(&mut line).await.unwrap_or(0) > 0 {
            stderr_lines.push_str(&line);
            line.clear();
        }
        stderr_lines
    });

    while let Ok(Some(line)) = lines.next_line().await {
        // Cancel check (inline; check_cancelled is private + anyhow-typed).
        // On cancel: kill ffmpeg, remove partial output, stop the progress
        // emitter (prevents progress ghost), reap stderr task, then return.
        if let Some(t) = cancel_token {
            if t.is_cancelled() {
                // Kill ffmpeg; its stderr closes and the stderr_task winds down
                // on its own (avoid moving stderr_task so the post-loop await
                // stays valid).
                let _ = child.kill().await;
                let _ = child.wait().await; // reap to avoid a zombie process
                let _ = tokio::fs::remove_file(output_path).await;
                let _ = emits.stop().await;
                return Err("ERR::CANCELLED".to_string());
            }
        }
        if let Some(time_str) = line.strip_prefix("out_time_ms=") {
            let out_time_us: u64 = time_str.trim().parse().unwrap_or(0);
            let out_time_ms = out_time_us / 1000;

            let total_duration_ms = duration_ms.unwrap_or(300_000);
            let percentage = if total_duration_ms > 0 {
                (out_time_ms as f64 / total_duration_ms as f64) * 100.0
            } else {
                0.0
            };

            let clamped_percentage = percentage.min(95.0);
            emits.update_progress((clamped_percentage as u64) * 1024 * 1024);
        }

        if line == "progress=end" {
            break;
        }
    }

    let status = child
        .wait()
        .await
        .map_err(|e| format!("Failed to wait for ffmpeg: {e}"))?;

    let stderr_output = stderr_task
        .await
        .unwrap_or_else(|e| format!("Failed to read stderr: {e}"));

    if !status.success() {
        // ffmpeg didn't finish cleanly. If a cancel was requested, report it
        // as cancelled and remove the partial output.
        if let Some(t) = cancel_token {
            if t.is_cancelled() {
                let _ = tokio::fs::remove_file(output_path).await;
                let _ = emits.stop().await;
                return Err("ERR::CANCELLED".to_string());
            }
        }
        return Err(format!(
            "ffmpeg failed to merge.\nExit code: {:?}\nstderr: {}",
            status.code(),
            stderr_output
        ));
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(unix)]
    use serial_test::serial;

    #[test]
    fn all_download_sources_match_platform_and_have_pinned_checksums() {
        for (os, arch, name) in [
            ("windows", "x86_64", "ffmpeg-win32-x64.gz"),
            ("macos", "aarch64", "ffmpeg-darwin-arm64.gz"),
            ("macos", "x86_64", "ffmpeg-darwin-x64.gz"),
            ("linux", "x86_64", "ffmpeg-linux-x64.gz"),
            ("linux", "aarch64", "ffmpeg-linux-arm64.gz"),
        ] {
            let sources = download_sources(os, arch).unwrap();
            assert_eq!(sources.len(), 2);
            assert_eq!(
                sources[0].url,
                format!(
                    "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/{name}"
                )
            );
            assert_eq!(
                sources[1].url,
                format!("https://registry.npmmirror.com/-/binary/ffmpeg-static/b6.1.1/{name}")
            );
            for source in &sources {
                assert_eq!(source.filename, name);
                assert_eq!(source.sha256.len(), 64);
                assert!(source.sha256.bytes().all(|byte| byte.is_ascii_hexdigit()));
            }
            assert_eq!(sources[0].sha256, sources[1].sha256);
        }
        assert!(download_sources("windows", "arm").unwrap().is_empty());
    }

    #[tokio::test]
    async fn unpack_archive_skips_directory_entries() {
        use std::io::Write;
        let tmp = tempfile::tempdir().unwrap();
        let zip_path = tmp.path().join("payload.zip");
        let mut w = zip::ZipWriter::new(File::create(&zip_path).unwrap());
        let opts = zip::write::SimpleFileOptions::default();
        w.add_directory("bin/", opts).unwrap();
        w.start_file("bin/ffmpeg", opts).unwrap();
        w.write_all(b"#!/bin/sh\nexit 0\n").unwrap();
        w.finish().unwrap();

        let dest = tmp.path().join("dest");

        assert!(unpack_archive(&zip_path, &dest).await.unwrap());
        assert!(dest.join("bin").join("ffmpeg").is_file());
        // The directory entry must be skipped, not extracted as a file
        assert!(!dest.join("bin").is_file());
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn unavailable_primary_switches_to_verified_mirror() {
        let server = wiremock::MockServer::start().await;
        let body = fake_ffmpeg_zip(0);
        let sha256 = format!("{:x}", Sha256::digest(&body));
        mount_archive(&server, body).await;
        let sources = vec![
            FfmpegSource {
                url: format!("{}/blocked", server.uri()),
                filename: "blocked.zip".into(),
                sha256: sha256.clone(),
            },
            FfmpegSource {
                url: format!("{}/ffmpeg.zip", server.uri()),
                filename: "ffmpeg.zip".into(),
                sha256,
            },
        ];
        let app = tauri::test::mock_app();
        let tmp = tempfile::tempdir().unwrap();
        assert!(install_from_sources(app.handle(), tmp.path(), &sources, 1)
            .await
            .unwrap());
        assert!(build_ffmpeg_bin_path(tmp.path()).exists());
    }

    #[tokio::test]
    async fn checksum_mismatch_is_reported_and_never_installed() {
        let server = wiremock::MockServer::start().await;
        mount_archive(&server, fake_ffmpeg_zip(0)).await;
        let sources = vec![FfmpegSource {
            url: format!("{}/ffmpeg.zip", server.uri()),
            filename: "ffmpeg.zip".into(),
            sha256: "0".repeat(64),
        }];
        let app = tauri::test::mock_app();
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("install");
        let error = install_from_sources(app.handle(), &root, &sources, 1)
            .await
            .unwrap_err();
        assert!(error.to_string().contains("checksum mismatch"));
        assert!(!root.exists());
    }

    #[tokio::test]
    async fn checksum_is_checked_before_archive_extraction() {
        let server = wiremock::MockServer::start().await;
        mount_archive(&server, fake_ffmpeg_zip(0)).await;
        let tmp = tempfile::tempdir().unwrap();
        let error = install_from_mock(&server, tmp.path(), &"0".repeat(64))
            .await
            .unwrap_err();
        assert!(error.to_string().contains("checksum mismatch"));
        assert!(tmp.path().join("ffmpeg.zip").exists());
        assert!(!tmp.path().join("padding.bin").exists());
        assert!(!build_ffmpeg_bin_path(tmp.path()).exists());
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn corrupt_primary_switches_to_verified_mirror() {
        let primary = wiremock::MockServer::start().await;
        let mirror = wiremock::MockServer::start().await;
        mount_archive(&primary, fake_ffmpeg_zip(1)).await;
        let body = fake_ffmpeg_zip(0);
        let sha256 = format!("{:x}", Sha256::digest(&body));
        mount_archive(&mirror, body).await;
        let sources = [primary.uri(), mirror.uri()].map(|base| FfmpegSource {
            url: format!("{base}/ffmpeg.zip"),
            filename: "ffmpeg.zip".into(),
            sha256: sha256.clone(),
        });
        let app = tauri::test::mock_app();
        let tmp = tempfile::tempdir().unwrap();
        assert!(install_from_sources(app.handle(), tmp.path(), &sources, 1)
            .await
            .unwrap());
        assert!(!primary.received_requests().await.unwrap().is_empty());
        assert!(!mirror.received_requests().await.unwrap().is_empty());
        assert_eq!(
            fs::read_to_string(build_ffmpeg_bin_path(tmp.path())).unwrap(),
            "#!/bin/sh\nexit 0\n"
        );
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn bundled_ffmpeg_is_copied_without_removing_distribution() {
        let tmp = tempfile::tempdir().unwrap();
        let bundled = tmp.path().join("bundled");
        let installed = tmp.path().join("installed");
        assert!(!install_bundled_ffmpeg(&bundled, &installed).await.unwrap());
        write_fake_ffmpeg_bin(&bundled, 0);
        fs::write(bundled.join("LICENSE"), "test license").unwrap();
        assert!(install_bundled_ffmpeg(&bundled, &installed).await.unwrap());
        assert!(build_ffmpeg_bin_path(&bundled).exists());
        assert_eq!(
            fs::read_to_string(installed.join("LICENSE")).unwrap(),
            "test license"
        );
        write_fake_ffmpeg_bin(&bundled, 1);
        assert!(install_bundled_ffmpeg(&bundled, &installed).await.is_err());
        assert!(bundled.exists());
    }

    #[tokio::test]
    async fn gzip_binary_is_normalized_to_existing_library_layout() {
        use std::io::Write;
        let tmp = tempfile::tempdir().unwrap();
        let archive = tmp.path().join("ffmpeg.gz");
        let mut encoder = flate2::write::GzEncoder::new(
            File::create(&archive).unwrap(),
            flate2::Compression::default(),
        );
        encoder.write_all(b"ffmpeg binary").unwrap();
        encoder.finish().unwrap();
        let root = tmp.path().join("lib");
        assert!(unpack_archive(&archive, &root).await.unwrap());
        assert_eq!(
            fs::read(build_ffmpeg_bin_path(&root)).unwrap(),
            b"ffmpeg binary"
        );
    }

    #[tokio::test]
    async fn zip_cannot_write_outside_install_directory() {
        use std::io::Write;
        let tmp = tempfile::tempdir().unwrap();
        let archive = tmp.path().join("ffmpeg.zip");
        let mut zip = zip::ZipWriter::new(File::create(&archive).unwrap());
        zip.start_file("../escaped", zip::write::SimpleFileOptions::default())
            .unwrap();
        zip.write_all(b"invalid").unwrap();
        zip.finish().unwrap();
        assert!(unpack_archive(&archive, &tmp.path().join("lib"))
            .await
            .is_err());
        assert!(!tmp.path().join("escaped").exists());
    }

    /// Asserts the arg list contains `-c:a <expected>` as an adjacent pair.
    ///
    /// A plain `.contains("copy")` check would also pass for `-c:v copy`, so we
    /// verify positional pairing to catch a real codec swap regression.
    fn assert_audio_codec_pair(args: &[String], expected: &str) {
        let i = args
            .iter()
            .position(|a| a == "-c:a")
            .expect("-c:a flag must be present in merge args");
        assert_eq!(
            args.get(i + 1).map(String::as_str),
            Some(expected),
            "audio codec after -c:a"
        );
    }

    #[test]
    fn none_mode_copy_uses_audio_copy() {
        let args = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &MergeMode::None,
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        assert_audio_codec_pair(&args, "copy");
    }

    #[test]
    fn none_mode_aac_uses_audio_aac() {
        let args = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &MergeMode::None,
            AudioCodec::Aac,
            None,
        )
        .unwrap();
        assert_audio_codec_pair(&args, "aac");
    }

    #[test]
    fn softsub_mode_copy_uses_audio_copy() {
        let subtitles = vec![SubtitleMergeOptions {
            path: std::path::PathBuf::from("subtitle1.srt"),
            language: "eng".to_string(),
            title: "English".to_string(),
        }];
        let args = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &MergeMode::SoftSub(subtitles),
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        assert_audio_codec_pair(&args, "copy");
        // Subtitle-specific flags must still be emitted alongside the audio codec.
        assert!(args.contains(&"-c:s".to_string()));
        assert!(args.contains(&"mov_text".to_string()));
    }

    #[test]
    fn softsub_mode_aac_uses_audio_aac() {
        let subtitles = vec![SubtitleMergeOptions {
            path: std::path::PathBuf::from("subtitle1.srt"),
            language: "eng".to_string(),
            title: "English".to_string(),
        }];
        let args = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &MergeMode::SoftSub(subtitles),
            AudioCodec::Aac,
            None,
        )
        .unwrap();
        assert_audio_codec_pair(&args, "aac");
    }

    #[test]
    fn hardsub_mode_copy_uses_audio_copy() {
        let subtitle = SubtitleMergeOptions {
            path: std::path::PathBuf::from("subtitle.srt"),
            language: "eng".to_string(),
            title: "English".to_string(),
        };
        let args = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &MergeMode::HardSub(subtitle),
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        assert_audio_codec_pair(&args, "copy");
        // HardSub always re-encodes video to burn subtitles in; that is unaffected.
        assert!(args.contains(&"-vf".to_string()));
        assert!(args.contains(&"libx264".to_string()));
    }

    #[test]
    fn hardsub_mode_aac_uses_audio_aac() {
        let subtitle = SubtitleMergeOptions {
            path: std::path::PathBuf::from("subtitle.srt"),
            language: "eng".to_string(),
            title: "English".to_string(),
        };
        let args = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &MergeMode::HardSub(subtitle),
            AudioCodec::Aac,
            None,
        )
        .unwrap();
        assert_audio_codec_pair(&args, "aac");
    }
    // ---- R6: merge args builder, install path helpers ----

    fn sub(path: &str, lang: &str, title: &str) -> SubtitleMergeOptions {
        SubtitleMergeOptions {
            path: std::path::PathBuf::from(path),
            language: lang.to_string(),
            title: title.to_string(),
        }
    }

    #[test]
    fn merge_args_none_mode_is_stream_copy() {
        let args = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &MergeMode::None,
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        let joined = args.join(" ");
        assert!(joined.contains("-c:v copy"));
        assert!(joined.contains("-c:a copy"));
        assert!(!joined.contains("-vf"));
        assert!(joined.contains("-progress pipe:1"));
        assert_eq!(args.last().unwrap(), "out.mp4");
    }

    #[test]
    fn merge_args_aac_fallback_only_changes_audio_codec() {
        let copy = build_merge_args(
            "v",
            Some("a"),
            "o",
            &MergeMode::None,
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        let aac =
            build_merge_args("v", Some("a"), "o", &MergeMode::None, AudioCodec::Aac, None).unwrap();
        assert!(copy.contains(&"-c:a".to_string()) && copy.contains(&"copy".to_string()));
        assert!(aac.contains(&"-c:a".to_string()) && aac.contains(&"aac".to_string()));
        // Only the codec token differs: identical arg count and layout
        assert_eq!(copy.len(), aac.len());
    }

    #[test]
    fn merge_args_softsub_maps_and_tags_each_track() {
        let mode = MergeMode::SoftSub(vec![
            sub("/s/eng.ass", "eng", "English"),
            sub("/s/chi.ass", "chi", "Chinese"),
        ]);
        let args =
            build_merge_args("v", Some("a"), "out.mp4", &mode, AudioCodec::Copy, None).unwrap();
        let joined = args.join(" ");

        // two extra inputs after video+audio
        assert!(joined.contains("-i /s/eng.ass"));
        assert!(joined.contains("-i /s/chi.ass"));
        // maps: 0:v, 1:a, then one per subtitle starting at stream 2
        assert!(joined.contains("-map 0:v"));
        assert!(joined.contains("-map 1:a"));
        assert!(joined.contains("-map 2:0"));
        assert!(joined.contains("-map 3:0"));
        // per-track mov_text metadata
        assert!(joined.contains("-metadata:s:s:0 language=eng"));
        assert!(joined.contains("-metadata:s:s:0 title=English"));
        assert!(joined.contains("-metadata:s:s:1 language=chi"));
        assert!(joined.contains("-metadata:s:s:1 title=Chinese"));
        assert!(joined.contains("-c:s mov_text"));
    }

    #[test]
    fn merge_args_video_only_none_mode_is_single_input_stream_copy() {
        // Silent source (issue #446): no audio input, no -c:a.
        let args = build_merge_args(
            "v.m4s",
            None,
            "out.mp4",
            &MergeMode::None,
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        let joined = args.join(" ");
        assert!(joined.contains("-c:v copy"));
        assert!(!joined.contains("-c:a"));
        assert_eq!(joined.matches("-i").count(), 1, "single input only");
        assert_eq!(args.last().unwrap(), "out.mp4");
    }

    #[test]
    fn merge_args_video_only_softsub_maps_subtitles_from_index_one() {
        let mode = MergeMode::SoftSub(vec![sub("/s/eng.ass", "eng", "English")]);
        let args = build_merge_args("v", None, "out.mp4", &mode, AudioCodec::Copy, None).unwrap();
        let joined = args.join(" ");
        assert!(!joined.contains("-map 1:a"));
        assert!(joined.contains("-map 0:v"));
        assert!(joined.contains("-map 1:0"));
        assert!(joined.contains("-c:s mov_text"));
    }

    #[test]
    fn merge_args_hardsub_escapes_filter_specials() {
        let mode = MergeMode::HardSub(sub(r"/tmp/C:\subs'x.ass", "eng", "English"));
        let args = build_merge_args("v", Some("a"), "o", &mode, AudioCodec::Aac, None).unwrap();

        // Exact filter assertion: loose contains-checks pass even when the
        // escape ORDER regresses (colon-before-backslash still contains
        // "\:"), so pin the full expected filter grammar instead:
        // backslash doubled first, then ':' escaped, then single quotes.
        let vf_index = args.iter().position(|a| a == "-vf").unwrap();
        assert_eq!(
            args[vf_index + 1],
            "subtitles='/tmp/C\\:\\\\subs'\\\\\\''x.ass'"
        );
        assert!(args.contains(&"libx264".to_string()));
        assert!(args.contains(&"-preset".to_string()) && args.contains(&"fast".to_string()));
    }

    fn tags(title: Option<&str>, artist: Option<&str>, cover: Option<&str>) -> FileTags {
        FileTags {
            title: title.map(String::from),
            artist: artist.map(String::from),
            cover_path: cover.map(std::path::PathBuf::from),
        }
    }

    fn joined(args: &[String]) -> String {
        args.join("\u{1f}")
    }

    #[test]
    fn merge_args_tags_write_title_and_artist_only() {
        let t = tags(Some("題名: 1/2?"), Some("UP主"), None);
        let args = build_merge_args(
            "v",
            Some("a"),
            "out.mp4",
            &MergeMode::None,
            AudioCodec::Copy,
            Some(&t),
        )
        .unwrap();
        let joined = joined(&args);
        assert!(joined.contains("-metadata\u{1f}title=題名: 1/2?\u{1f}-metadata\u{1f}artist=UP主"));
        assert!(joined.contains("-c:v\u{1f}copy"));
        assert!(!joined.contains("-map"));
    }

    #[test]
    fn merge_args_tags_pass_option_like_title_as_single_argv() {
        let t = tags(Some("-metadata x=y\n第二行"), None, None);
        let args = build_merge_args(
            "v",
            Some("a"),
            "out.mp4",
            &MergeMode::None,
            AudioCodec::Copy,
            Some(&t),
        )
        .unwrap();
        let i = args.iter().position(|a| a == "-metadata").unwrap();
        assert_eq!(args[i + 1], "title=-metadata x=y\n第二行");
        assert_eq!(
            joined(&args[i + 2..]),
            "-progress\u{1f}pipe:1\u{1f}-y\u{1f}out.mp4"
        );
    }

    #[test]
    fn merge_args_cover_is_last_input_and_attached_pic() {
        let t = tags(None, None, Some("/lib/temp_cover_dl-1.jpg"));
        let args = build_merge_args(
            "v",
            Some("a"),
            "out.mp4",
            &MergeMode::None,
            AudioCodec::Copy,
            Some(&t),
        )
        .unwrap();
        let joined = joined(&args);
        assert!(joined
            .starts_with("-i\u{1f}v\u{1f}-i\u{1f}a\u{1f}-i\u{1f}/lib/temp_cover_dl-1.jpg\u{1f}"));
        assert!(joined.contains("-map\u{1f}0:v\u{1f}-map\u{1f}1:a\u{1f}-map\u{1f}2:v"));
        assert!(joined.contains("-c:v:0\u{1f}copy"));
        assert!(joined.contains("-c:v:1\u{1f}copy\u{1f}-disposition:v:1\u{1f}attached_pic"));
        assert!(!joined.contains("-c:v\u{1f}"));
        assert_eq!(args.last().unwrap(), "out.mp4");
    }

    #[test]
    fn merge_args_softsub_cover_input_index_follows_subtitles() {
        let mode = MergeMode::SoftSub(vec![
            sub("/s/eng.ass", "eng", "English"),
            sub("/s/chi.ass", "chi", "Chinese"),
        ]);
        let t = tags(None, None, Some("/lib/c.jpg"));
        let args =
            build_merge_args("v", Some("a"), "out.mp4", &mode, AudioCodec::Copy, Some(&t)).unwrap();
        let joined = joined(&args);
        assert_eq!(joined.matches("-i\u{1f}").count(), 5);
        assert!(joined.contains(
            "-map\u{1f}0:v\u{1f}-map\u{1f}1:a\u{1f}-map\u{1f}2:0\u{1f}-map\u{1f}3:0\u{1f}-map\u{1f}4:v"
        ));
        assert!(joined.contains("-c:v:0\u{1f}copy\u{1f}-c:a\u{1f}copy\u{1f}-c:s\u{1f}mov_text"));
    }

    #[test]
    fn merge_args_video_only_softsub_cover_index_is_one_plus_subs() {
        let mode = MergeMode::SoftSub(vec![sub("/s/eng.ass", "eng", "English")]);
        let t = tags(None, None, Some("/lib/c.jpg"));
        let args =
            build_merge_args("v", None, "out.mp4", &mode, AudioCodec::Copy, Some(&t)).unwrap();
        let joined = joined(&args);
        assert!(
            joined.starts_with("-i\u{1f}v\u{1f}-i\u{1f}/s/eng.ass\u{1f}-i\u{1f}/lib/c.jpg\u{1f}")
        );
        assert!(joined.contains("-map\u{1f}0:v\u{1f}-map\u{1f}1:0\u{1f}-map\u{1f}2:v"));
        assert!(!joined.contains("-c:a"));
    }

    #[test]
    fn merge_args_video_only_none_cover_is_second_input() {
        let t = tags(None, None, Some("/lib/c.jpg"));
        let args = build_merge_args(
            "v",
            None,
            "out.mp4",
            &MergeMode::None,
            AudioCodec::Copy,
            Some(&t),
        )
        .unwrap();
        assert_eq!(
            joined(&args),
            "-i\u{1f}v\u{1f}-i\u{1f}/lib/c.jpg\u{1f}-map\u{1f}0:v\u{1f}-map\u{1f}1:v\u{1f}\
             -c:v:0\u{1f}copy\u{1f}-c:v:1\u{1f}copy\u{1f}-disposition:v:1\u{1f}attached_pic\u{1f}\
             -progress\u{1f}pipe:1\u{1f}-y\u{1f}out.mp4"
        );
    }

    #[test]
    fn merge_args_hardsub_cover_targets_first_video_stream_only() {
        let mode = MergeMode::HardSub(sub("/s/eng.ass", "eng", "English"));
        let t = tags(None, None, Some("/lib/c.jpg"));
        let args =
            build_merge_args("v", Some("a"), "out.mp4", &mode, AudioCodec::Copy, Some(&t)).unwrap();
        let joined = joined(&args);
        assert!(joined.contains("-map\u{1f}0:v\u{1f}-map\u{1f}1:a\u{1f}-map\u{1f}2:v"));
        assert!(joined.contains("-filter:v:0\u{1f}subtitles='/s/eng.ass'\u{1f}-c:v:0\u{1f}libx264"));
        assert!(!joined.contains("-vf\u{1f}"));
        assert!(joined.contains("-c:v:1\u{1f}copy"));
    }

    #[test]
    fn merge_args_tags_identical_across_audio_codec_fallback() {
        let t = tags(Some("T"), Some("U"), Some("/lib/c.jpg"));
        let mode = MergeMode::SoftSub(vec![sub("/s/e.ass", "eng", "English")]);
        let copy =
            build_merge_args("v", Some("a"), "o", &mode, AudioCodec::Copy, Some(&t)).unwrap();
        let aac = build_merge_args("v", Some("a"), "o", &mode, AudioCodec::Aac, Some(&t)).unwrap();
        let tail = "-c:v:1\u{1f}copy\u{1f}-disposition:v:1\u{1f}attached_pic\u{1f}-metadata\u{1f}title=T\u{1f}-metadata\u{1f}artist=U\u{1f}-progress\u{1f}pipe:1\u{1f}-y\u{1f}o";
        assert_eq!(copy.len(), aac.len());
        assert!(joined(&copy).contains("-map\u{1f}3:v"));
        assert!(joined(&copy).ends_with(tail));
        assert!(joined(&aac).ends_with(tail));
        assert_audio_codec_pair(&copy, "copy");
        assert_audio_codec_pair(&aac, "aac");
    }

    #[test]
    fn build_ffmpeg_bin_path_matches_platform_layout() {
        let base = std::path::Path::new("/lib");
        let bin = build_ffmpeg_bin_path(base);
        if cfg!(target_os = "windows") {
            assert_eq!(
                bin,
                base.join("ffmpeg-master-latest-win64-gpl")
                    .join("bin")
                    .join("ffmpeg.exe")
            );
        } else if cfg!(target_os = "linux") {
            assert_eq!(
                bin,
                base.join("ffmpeg-master-latest-linux64-gpl")
                    .join("bin")
                    .join("ffmpeg")
            );
        } else {
            assert_eq!(bin, base.join("ffmpeg"));
        }
    }

    #[test]
    fn cleanup_ffmpeg_dir_removes_dir_file_or_nothing() {
        let tmp = tempfile::tempdir().unwrap();

        let dir = tmp.path().join("dir-root");
        std::fs::create_dir_all(dir.join("nested")).unwrap();
        std::fs::write(dir.join("nested").join("x.bin"), b"x").unwrap();
        cleanup_ffmpeg_dir(&dir);
        assert!(!dir.exists(), "directory tree removed");

        let file = tmp.path().join("file-root");
        std::fs::write(&file, b"x").unwrap();
        cleanup_ffmpeg_dir(&file);
        assert!(!file.exists(), "single file removed");

        // Missing path must not panic
        cleanup_ffmpeg_dir(&tmp.path().join("absent"));
    }

    #[test]
    fn copy_dir_recursive_copies_nested_tree() {
        let tmp = tempfile::tempdir().unwrap();
        let from = tmp.path().join("src");
        std::fs::create_dir_all(from.join("a").join("b")).unwrap();
        std::fs::write(from.join("top.txt"), b"top").unwrap();
        std::fs::write(from.join("a").join("mid.txt"), b"mid").unwrap();
        std::fs::write(from.join("a").join("b").join("leaf.txt"), b"leaf").unwrap();

        let to = tmp.path().join("dst");
        copy_dir_recursive(&from, &to).unwrap();

        assert_eq!(std::fs::read(to.join("top.txt")).unwrap(), b"top");
        assert_eq!(std::fs::read(to.join("a").join("mid.txt")).unwrap(), b"mid");
        assert_eq!(
            std::fs::read(to.join("a").join("b").join("leaf.txt")).unwrap(),
            b"leaf"
        );
    }

    #[test]
    fn copy_dir_recursive_empty_source_creates_dest_dir() {
        // An empty source still creates the dest (create_dir_all runs
        // before iteration); harmless for the lib-move callers, and it
        // is what keeps root-level files copyable regardless of the
        // readdir order (see the comment in copy_dir_recursive).
        let tmp = tempfile::tempdir().unwrap();
        let empty_src = tmp.path().join("empty");
        std::fs::create_dir_all(&empty_src).unwrap();
        let to = tmp.path().join("dst");
        copy_dir_recursive(&empty_src, &to).unwrap();
        assert!(to.is_dir(), "empty source still creates the dest dir");
    }

    // ---- PR⑥: install/validate/move E2E (issue #646) ----
    //
    // The fakes below are shell scripts standing in for the ffmpeg binary:
    // `validate_command` judges only the exit status of its AAC-encode probe,
    // so a script exiting 0 (or 1) reproduces a healthy (or corrupt) binary
    // without the real ~80 MB download.

    /// Archive-member path of the ffmpeg binary for the current platform
    /// (mirrors `build_ffmpeg_bin_path` relative to the archive root).
    fn platform_bin_rel_path() -> &'static str {
        if cfg!(target_os = "windows") {
            "ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe"
        } else if cfg!(target_os = "linux") {
            "ffmpeg-master-latest-linux64-gpl/bin/ffmpeg"
        } else {
            "ffmpeg"
        }
    }

    /// Writes a fake executable (script) at the platform bin path under
    /// `root`, creating parent dirs, and marks it executable.
    #[cfg(unix)]
    fn write_fake_ffmpeg_bin(root: &Path, exit_code: i32) {
        let bin = build_ffmpeg_bin_path(root);
        std::fs::create_dir_all(bin.parent().unwrap()).unwrap();
        std::fs::write(&bin, format!("#!/bin/sh\nexit {exit_code}\n")).unwrap();
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o755)).unwrap();
    }

    /// Builds an in-memory zip archive containing the fake ffmpeg binary at
    /// the platform layout path. `unpack_archive` dispatches on extension, so
    /// the zip route works on every OS (Linux CI included, no xz encoder
    /// needed). The padding member keeps the archive above MIN_MEDIA_BYTES
    /// (1 KiB), below which `download_url` rejects the payload as invalid
    /// media — a real ffmpeg zip is tens of MB.
    fn fake_ffmpeg_zip(exit_code: i32) -> Vec<u8> {
        use std::io::Write;
        let mut w = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        let opts: zip::write::SimpleFileOptions = zip::write::SimpleFileOptions::default();
        w.start_file(platform_bin_rel_path(), opts).unwrap();
        w.write_all(format!("#!/bin/sh\nexit {exit_code}\n").as_bytes())
            .unwrap();
        // Stored (uncompressed): deflating 4 KiB of zeros shrinks the
        // archive below MIN_MEDIA_BYTES and download_url rejects it as
        // invalid media.
        w.start_file(
            "padding.bin",
            opts.compression_method(zip::CompressionMethod::Stored),
        )
        .unwrap();
        let padding: Vec<u8> = (0..4096u32).map(|i| (i % 251) as u8).collect();
        w.write_all(&padding).unwrap();
        w.finish().unwrap().into_inner()
    }

    /// Serves `body` at `/ffmpeg.zip` in the 206 + Content-Range shape that
    /// satisfies both the CDN probe and the segment GET inside `download_url`
    /// (same contract as `mount_good_media` in handlers/bilibili.rs).
    async fn mount_archive(server: &wiremock::MockServer, body: Vec<u8>) {
        wiremock::Mock::given(wiremock::matchers::method("GET"))
            .and(wiremock::matchers::path("/ffmpeg.zip"))
            .respond_with(
                wiremock::ResponseTemplate::new(206)
                    .insert_header(
                        "Content-Range",
                        format!("bytes 0-{}/{}", body.len() - 1, body.len()),
                    )
                    .insert_header("Content-Type", "application/zip")
                    .set_body_bytes(body),
            )
            .mount(server)
            .await;
    }

    /// Drives `install_ffmpeg_in_dir` against a wiremock server serving
    /// `/ffmpeg.zip`, landing the install in `root`.
    async fn install_from_mock(
        server: &wiremock::MockServer,
        root: &Path,
        sha256: &str,
    ) -> anyhow::Result<bool> {
        let app = tauri::test::mock_app();
        install_ffmpeg_in_dir(
            app.handle(),
            root,
            &format!("{}/ffmpeg.zip", server.uri()),
            "ffmpeg.zip",
            1,
            sha256,
        )
        .await
    }

    #[tokio::test]
    async fn validate_ffmpeg_in_dir_missing_root_is_false_without_side_effects() {
        let tmp = tempfile::tempdir().unwrap();
        assert!(!validate_ffmpeg_in_dir(&tmp.path().join("ffmpeg")).await);
    }

    #[tokio::test]
    async fn validate_ffmpeg_in_dir_missing_binary_cleans_root() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("ffmpeg");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(root.join("stray.txt"), b"partial install").unwrap();

        assert!(!validate_ffmpeg_in_dir(&root).await);
        assert!(!root.exists(), "partial install tree is removed");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn validate_ffmpeg_in_dir_failing_probe_cleans_root() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("ffmpeg");
        write_fake_ffmpeg_bin(&root, 1);

        assert!(!validate_ffmpeg_in_dir(&root).await);
        assert!(!root.exists(), "corrupt binary tree is removed");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn validate_ffmpeg_in_dir_passing_probe_keeps_tree() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("ffmpeg");
        write_fake_ffmpeg_bin(&root, 0);
        std::fs::write(root.join("stray.txt"), b"keep me").unwrap();

        assert!(validate_ffmpeg_in_dir(&root).await);
        assert!(root.join("stray.txt").exists(), "valid tree is kept");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn install_ffmpeg_in_dir_downloads_unpacks_and_validates() {
        let server = wiremock::MockServer::start().await;
        let body = fake_ffmpeg_zip(0);
        let sha256 = format!("{:x}", Sha256::digest(&body));
        mount_archive(&server, body).await;

        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("ffmpeg");
        let ok = install_from_mock(&server, &root, &sha256).await.unwrap();

        assert!(ok);
        let bin = build_ffmpeg_bin_path(&root);
        assert!(bin.exists(), "binary lands at the platform layout path");
        use std::os::unix::fs::PermissionsExt;
        let mode = std::fs::metadata(&bin).unwrap().permissions().mode();
        assert_ne!(mode & 0o111, 0, "chmod +x ran on the binary");
        assert!(!root.join("ffmpeg.zip").exists(), "archive removed");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn install_ffmpeg_in_dir_invalid_binary_removes_root() {
        let server = wiremock::MockServer::start().await;
        let body = fake_ffmpeg_zip(1);
        let sha256 = format!("{:x}", Sha256::digest(&body));
        mount_archive(&server, body).await;

        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("ffmpeg");
        let ok = install_from_mock(&server, &root, &sha256).await.unwrap();

        // Post-install validation failed: the whole tree is removed so the
        // next launch re-downloads from scratch (issue #440).
        assert!(!ok);
        assert!(!root.exists(), "corrupt install tree is removed");
    }

    #[tokio::test]
    async fn install_ffmpeg_in_dir_download_failure_preserves_error() {
        // No mocks mounted: the download 404s.
        let server = wiremock::MockServer::start().await;

        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("ffmpeg");
        let error = install_from_mock(&server, &root, &"0".repeat(64))
            .await
            .unwrap_err();

        assert!(error.to_string().contains("FFmpeg download failed"));
        assert!(
            !build_ffmpeg_bin_path(&root).exists(),
            "no binary after a failed download"
        );
    }

    #[tokio::test]
    async fn unpack_archive_zip_extracts_nested_paths() {
        use std::io::Write;
        let tmp = tempfile::tempdir().unwrap();
        let zip_path = tmp.path().join("payload.zip");
        let mut w = zip::ZipWriter::new(File::create(&zip_path).unwrap());
        let opts: zip::write::SimpleFileOptions = zip::write::SimpleFileOptions::default();
        w.start_file("nested/dir/file.txt", opts).unwrap();
        w.write_all(b"payload").unwrap();
        w.finish().unwrap();

        let dest = tmp.path().join("out");
        assert!(unpack_archive(&zip_path, &dest).await.unwrap());
        assert_eq!(
            std::fs::read(dest.join("nested/dir/file.txt")).unwrap(),
            b"payload"
        );
    }

    #[tokio::test]
    async fn unpack_archive_unsupported_extension_returns_false() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("payload.txt");
        std::fs::write(&path, b"not an archive").unwrap();

        let dest = tmp.path().join("out");
        assert!(!unpack_archive(&path, &dest).await.unwrap());
        assert!(!dest.join("payload.txt").exists(), "nothing extracted");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn move_ffmpeg_copies_validates_and_removes_source() {
        let tmp = tempfile::tempdir().unwrap();
        let from = tmp.path().join("old-ffmpeg");
        write_fake_ffmpeg_bin(&from, 0);
        std::fs::write(from.join("extra.txt"), b"part of the install").unwrap();
        let to = tmp.path().join("new-ffmpeg");

        move_ffmpeg(from.clone(), to.clone()).await.unwrap();

        assert!(build_ffmpeg_bin_path(&to).exists(), "binary copied over");
        assert!(to.join("extra.txt").exists(), "whole tree copied");
        assert!(!from.exists(), "source removed after validation");
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn move_ffmpeg_missing_source_bin_errors() {
        let tmp = tempfile::tempdir().unwrap();
        let from = tmp.path().join("old-ffmpeg");
        std::fs::create_dir_all(&from).unwrap();

        let err = move_ffmpeg(from.clone(), tmp.path().join("new-ffmpeg"))
            .await
            .unwrap_err();
        assert!(err.contains("Source ffmpeg binary not found"), "got: {err}");
        assert!(from.exists(), "source kept on failure");
    }

    // ---- merge_avs_with_ffmpeg e2e (fake ffmpeg scripts) ----

    /// Writes a custom fake-ffmpeg shell script at the platform bin path
    /// under `root` and returns the bin path (merge_avs_with_ffmpeg takes
    /// the bin path directly).
    #[cfg(unix)]
    fn write_ffmpeg_script(root: &Path, script: &str) -> PathBuf {
        let bin = build_ffmpeg_bin_path(root);
        std::fs::create_dir_all(bin.parent().unwrap()).unwrap();
        std::fs::write(&bin, script).unwrap();
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o755)).unwrap();
        bin
    }

    /// Fake ffmpeg that always succeeds and emits merge progress lines.
    #[cfg(unix)]
    const MERGE_OK_SCRIPT: &str =
        "#!/bin/sh\necho out_time_ms=1500000\necho progress=end\nexit 0\n";

    /// Fake ffmpeg whose AUDIO stream-copy invocation fails (the codec arg
    /// right after `-c:a`) while the AAC re-encode succeeds — drives the
    /// copy → AAC fallback path. The video codec stays `-c:v copy` in both
    /// attempts, so matching any standalone `copy` arg would fail both.
    #[cfg(unix)]
    const MERGE_COPY_FAIL_SCRIPT: &str = "#!/bin/sh\nprev=\nfor a in \"$@\"; do\n  if [ \"$prev\" = -c:a ] && [ \"$a\" = copy ]; then exit 1; fi\n  prev=$a\ndone\necho out_time_ms=1500000\necho progress=end\nexit 0\n";

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn merge_avs_copy_success_completes() {
        let app = tauri::test::mock_app();
        let tmp = tempfile::tempdir().unwrap();
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), MERGE_OK_SCRIPT);
        std::fs::write(tmp.path().join("v.m4s"), b"video-bytes").unwrap();
        std::fs::write(tmp.path().join("a.m4s"), b"audio-bytes").unwrap();

        merge_avs_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &tmp.path().join("v.m4s"),
            Some(&tmp.path().join("a.m4s")),
            &tmp.path().join("out.mp4"),
            Some("merge-copy-ok".into()),
            Some(2000),
            MergeMode::None,
            None,
            None,
        )
        .await
        .unwrap();
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn merge_avs_waits_for_integrity_check_before_returning() {
        let app = tauri::test::mock_app();
        let tmp = tempfile::tempdir().unwrap();
        let marker = tmp.path().join("probe-finished");
        let script = format!(
            "#!/bin/sh\nfor a in \"$@\"; do\n  if [ \"$a\" = null ]; then\n    sleep 0.3\n    touch '{}'\n    exit 0\n  fi\ndone\necho out_time_ms=1500000\necho progress=end\nexit 0\n",
            marker.display()
        );
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), &script);
        std::fs::write(tmp.path().join("v.m4s"), b"video-bytes").unwrap();
        std::fs::write(tmp.path().join("a.m4s"), b"audio-bytes").unwrap();

        merge_avs_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &tmp.path().join("v.m4s"),
            Some(&tmp.path().join("a.m4s")),
            &tmp.path().join("out.mp4"),
            Some("merge-probe-wait".into()),
            Some(2000),
            MergeMode::None,
            None,
            None,
        )
        .await
        .unwrap();

        assert!(
            marker.exists(),
            "merge must wait for the integrity check that reads the temp video"
        );
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn merge_avs_copy_failure_falls_back_to_aac_and_succeeds() {
        // Copy attempt fails (exit 1), the AAC re-encode succeeds: the
        // fallback must transparently complete the merge.
        let app = tauri::test::mock_app();
        let tmp = tempfile::tempdir().unwrap();
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), MERGE_COPY_FAIL_SCRIPT);
        std::fs::write(tmp.path().join("v.m4s"), b"video-bytes").unwrap();
        std::fs::write(tmp.path().join("a.m4s"), b"audio-bytes").unwrap();

        merge_avs_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &tmp.path().join("v.m4s"),
            Some(&tmp.path().join("a.m4s")),
            &tmp.path().join("out.mp4"),
            Some("merge-aac-fallback".into()),
            Some(2000),
            MergeMode::None,
            None,
            None,
        )
        .await
        .unwrap();
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn merge_avs_both_attempts_fail_returns_error() {
        let app = tauri::test::mock_app();
        let tmp = tempfile::tempdir().unwrap();
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), "#!/bin/sh\nexit 1\n");

        let err = merge_avs_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &tmp.path().join("v.m4s"),
            Some(&tmp.path().join("a.m4s")),
            &tmp.path().join("out.mp4"),
            None,
            None,
            MergeMode::None,
            None,
            None,
        )
        .await
        .unwrap_err();
        assert!(err.contains("ffmpeg failed to merge"), "got: {err}");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn merge_avs_video_only_failure_is_final() {
        // Video-only merges have no AAC fallback shape: the single failure
        // must surface directly.
        let app = tauri::test::mock_app();
        let tmp = tempfile::tempdir().unwrap();
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), "#!/bin/sh\nexit 1\n");

        let err = merge_avs_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &tmp.path().join("v.m4s"),
            None,
            &tmp.path().join("out.mp4"),
            None,
            None,
            MergeMode::None,
            None,
            None,
        )
        .await
        .unwrap_err();
        assert!(err.contains("ffmpeg failed to merge"), "got: {err}");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn merge_avs_cancelled_copy_skips_aac_fallback() {
        // Cancellation is a user action, not a transcode failure: the
        // pre-cancelled token must abort the copy attempt AND skip the AAC
        // fallback (a cancel must not trigger a re-encode).
        let app = tauri::test::mock_app();
        let tmp = tempfile::tempdir().unwrap();
        // Prints one stdout line (so the progress loop observes the cancel)
        // then sleeps: the kill happens on the line-read cancel check.
        // The integrity probe runs the same script; cancellation aborts it
        // (kill_on_drop), so its `sleep 5` never delays this test.
        let ffmpeg = write_ffmpeg_script(
            &tmp.path().join("ff"),
            "#!/bin/sh\necho running\nsleep 5\nexit 1\n",
        );
        let token = CancellationToken::new();
        token.cancel();

        let err = merge_avs_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &tmp.path().join("v.m4s"),
            Some(&tmp.path().join("a.m4s")),
            &tmp.path().join("out.mp4"),
            None,
            None,
            MergeMode::None,
            Some(token),
            None,
        )
        .await
        .unwrap_err();
        assert_eq!(err, "ERR::CANCELLED");
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn move_ffmpeg_missing_source_dir_errors() {
        let tmp = tempfile::tempdir().unwrap();
        let err = move_ffmpeg(tmp.path().join("old-ffmpeg"), tmp.path().join("new-ffmpeg"))
            .await
            .unwrap_err();
        assert!(
            err.contains("Source ffmpeg directory does not exist"),
            "got: {err}"
        );
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn move_ffmpeg_invalid_source_bin_errors() {
        let tmp = tempfile::tempdir().unwrap();
        let from = tmp.path().join("old-ffmpeg");
        write_ffmpeg_script(&from, "#!/bin/sh\nexit 1\n");

        let err = move_ffmpeg(from.clone(), tmp.path().join("new-ffmpeg"))
            .await
            .unwrap_err();
        assert!(
            err.contains("Source ffmpeg binary is not valid"),
            "got: {err}"
        );
        assert!(from.exists(), "source kept on failure");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn move_ffmpeg_replaces_existing_target() {
        let tmp = tempfile::tempdir().unwrap();
        let from = tmp.path().join("old-ffmpeg");
        write_ffmpeg_script(&from, MERGE_OK_SCRIPT);
        let to = tmp.path().join("new-ffmpeg");
        std::fs::create_dir_all(&to).unwrap();
        std::fs::write(to.join("stale.txt"), b"previous install").unwrap();

        move_ffmpeg(from.clone(), to.clone()).await.unwrap();

        assert!(build_ffmpeg_bin_path(&to).exists(), "binary moved over");
        assert!(!from.exists(), "source removed after validation");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn move_ffmpeg_copied_bin_invalid_cleans_target() {
        // The script succeeds only when invoked from the source path ($0),
        // so validation passes on the original and fails on the copy —
        // the copied tree must be cleaned up and the error surface.
        let tmp = tempfile::tempdir().unwrap();
        let from = tmp.path().join("old-ffmpeg");
        write_ffmpeg_script(
            &from,
            "#!/bin/sh\ncase \"$0\" in\n  *old-ffmpeg*) exit 0;;\n  *) exit 1;;\nesac\n",
        );
        let to = tmp.path().join("new-ffmpeg");

        let err = move_ffmpeg(from.clone(), to.clone()).await.unwrap_err();
        assert!(
            err.contains("Copied ffmpeg binary validation failed"),
            "got: {err}"
        );
        assert!(!to.exists(), "failed copy is cleaned up");
        assert!(from.exists(), "source kept for retry");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn merge_avs_passes_tags_to_both_codec_attempts() {
        let app = tauri::test::mock_app();
        let tmp = tempfile::tempdir().unwrap();
        let args_log = tmp.path().join("args.txt");
        let ffmpeg = write_ffmpeg_script(
            &tmp.path().join("ff"),
            &format!(
                "#!/bin/sh\necho \"$@\" >> {}\n{}",
                args_log.display(),
                MERGE_COPY_FAIL_SCRIPT
            ),
        );
        std::fs::write(tmp.path().join("v.m4s"), b"video-bytes").unwrap();
        std::fs::write(tmp.path().join("a.m4s"), b"audio-bytes").unwrap();

        merge_avs_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &tmp.path().join("v.m4s"),
            Some(&tmp.path().join("a.m4s")),
            &tmp.path().join("out.mp4"),
            Some("merge-tags".into()),
            Some(2000),
            MergeMode::None,
            None,
            Some(&FileTags {
                title: Some("T".into()),
                ..Default::default()
            }),
        )
        .await
        .unwrap();

        let log = std::fs::read_to_string(&args_log).unwrap();
        assert_eq!(log.matches("title=T").count(), 2);
    }

    fn danmaku_mode(base: MergeMode) -> MergeMode {
        MergeMode::Danmaku {
            subtitles: Box::new(base),
            ass: std::path::PathBuf::from("dm.ass"),
        }
    }

    #[test]
    fn danmaku_with_none_base_reencodes_video() {
        let args = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &danmaku_mode(MergeMode::None),
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        let vf = args.iter().position(|a| a == "-vf").unwrap();
        assert_eq!(args[vf + 1], "subtitles='dm.ass'");
        assert!(args.contains(&"libx264".to_string()) && args.contains(&"fast".to_string()));
        assert_audio_codec_pair(&args, "copy");
    }

    #[test]
    fn danmaku_with_softsub_keeps_tracks_and_reencodes_video() {
        let sub = SubtitleMergeOptions {
            path: "subtitle1.srt".into(),
            language: "eng".into(),
            title: "English".into(),
        };
        let args = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &danmaku_mode(MergeMode::SoftSub(vec![sub])),
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        assert!(args.contains(&"subtitles='dm.ass'".to_string()));
        assert!(args
            .windows(2)
            .any(|w| w[0] == "-i" && w[1] == "subtitle1.srt"));
        assert!(args.contains(&"mov_text".to_string()) && args.contains(&"libx264".to_string()));
        assert!(args.contains(&"2:0".to_string()));
    }

    #[test]
    fn danmaku_with_hardsub_chains_filters_danmaku_first() {
        let sub = SubtitleMergeOptions {
            path: "sub.srt".into(),
            language: "chi".into(),
            title: "中文".into(),
        };
        let args = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &danmaku_mode(MergeMode::HardSub(sub)),
            AudioCodec::Aac,
            None,
        )
        .unwrap();
        assert!(args.contains(&"subtitles='dm.ass',subtitles='sub.srt'".to_string()));
        assert_audio_codec_pair(&args, "aac");
    }

    #[test]
    fn danmaku_video_only_merges_reencode_video() {
        let args = build_merge_args(
            "v.m4s",
            None,
            "out.mp4",
            &danmaku_mode(MergeMode::None),
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        assert!(
            args.contains(&"subtitles='dm.ass'".to_string())
                && args.contains(&"libx264".to_string())
        );
        assert!(!args.contains(&"-c:a".to_string()));
    }

    #[test]
    fn base_unwraps_danmaku() {
        assert_eq!(danmaku_mode(MergeMode::None).base(), &MergeMode::None);
        assert_eq!(MergeMode::None.base(), &MergeMode::None);
    }

    #[test]
    fn danmaku_video_only_softsub_keeps_tracks_and_reencodes_video() {
        let sub = SubtitleMergeOptions {
            path: "subtitle1.srt".into(),
            language: "eng".into(),
            title: "English".into(),
        };
        let args = build_merge_args(
            "v.m4s",
            None,
            "out.mp4",
            &danmaku_mode(MergeMode::SoftSub(vec![sub])),
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        assert!(args.contains(&"subtitles='dm.ass'".to_string()));
        assert!(args
            .windows(2)
            .any(|w| w[0] == "-i" && w[1] == "subtitle1.srt"));
        assert!(args.contains(&"mov_text".to_string()) && args.contains(&"libx264".to_string()));
        assert!(!args.contains(&"-c:a".to_string()));
    }

    #[test]
    fn danmaku_video_only_hardsub_chains_filters() {
        let sub = SubtitleMergeOptions {
            path: "sub.srt".into(),
            language: "chi".into(),
            title: "中文".into(),
        };
        let args = build_merge_args(
            "v.m4s",
            None,
            "out.mp4",
            &danmaku_mode(MergeMode::HardSub(sub)),
            AudioCodec::Copy,
            None,
        )
        .unwrap();
        assert!(args.contains(&"subtitles='dm.ass',subtitles='sub.srt'".to_string()));
        assert!(!args.contains(&"-c:a".to_string()));
    }

    #[cfg(unix)]
    #[test]
    fn danmaku_with_non_utf8_ass_path_errors() {
        use std::ffi::OsString;
        use std::os::unix::ffi::OsStringExt;
        let mode = MergeMode::Danmaku {
            subtitles: Box::new(MergeMode::None),
            ass: std::path::PathBuf::from(OsString::from_vec(vec![b'd', 0x80, b'.'])),
        };
        let err = build_merge_args(
            "v.m4s",
            Some("a.m4s"),
            "out.mp4",
            &mode,
            AudioCodec::Copy,
            None,
        )
        .unwrap_err();
        assert_eq!(err, "Invalid path");
    }
}
