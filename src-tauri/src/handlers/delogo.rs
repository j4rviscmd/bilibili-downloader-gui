//! Logo Watermark Removal
//!
//! Removes fixed-position logos and watermarks from local MP4 files using
//! ffmpeg's `delogo` filter. The frontend picks the areas on an extracted
//! frame (`extract_video_frame`) and sends them as `LogoRect`s.

use crate::utils::ffmpeg_probe::probe_duration_sec;
use crate::utils::ffmpeg_progress::parse_out_time;
use crate::utils::paths::get_ffmpeg_path;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command as AsyncCommand;

/// Event name for logo removal progress updates emitted to the frontend.
pub const DELOGO_PROGRESS_EVENT: &str = "delogo://progress";

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LogoRect {
    pub x: u32,
    pub y: u32,
    pub w: u32,
    pub h: u32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DelogoOptions {
    pub input_path: String,
    pub output_path: String,
    pub rects: Vec<LogoRect>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DelogoResult {
    pub output_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DelogoProgressPayload {
    pub progress: f64,
    pub current_time_sec: f64,
    pub total_duration_sec: f64,
}

pub fn build_delogo_filter(rects: &[LogoRect]) -> String {
    rects
        .iter()
        .map(|r| format!("delogo=x={}:y={}:w={}:h={}", r.x, r.y, r.w, r.h))
        .collect::<Vec<_>>()
        .join(",")
}

pub fn build_remove_logo_args(
    input_path: &str,
    rects: &[LogoRect],
    output_path: &str,
) -> Vec<String> {
    vec![
        "-nostats".to_string(),
        "-stats_period".to_string(),
        "1".to_string(),
        "-progress".to_string(),
        "pipe:2".to_string(),
        "-i".to_string(),
        input_path.to_string(),
        "-vf".to_string(),
        build_delogo_filter(rects),
        "-c:v".to_string(),
        "libx264".to_string(),
        "-preset".to_string(),
        "medium".to_string(),
        "-crf".to_string(),
        "23".to_string(),
        "-c:a".to_string(),
        "copy".to_string(),
        "-y".to_string(),
        output_path.to_string(),
    ]
}

pub fn build_extract_frame_args(input_path: &str, time_sec: f64) -> Vec<String> {
    let time = if time_sec.is_finite() {
        time_sec.max(0.0)
    } else {
        0.0
    };
    vec![
        "-ss".to_string(),
        format!("{time:.3}"),
        "-i".to_string(),
        input_path.to_string(),
        "-frames:v".to_string(),
        "1".to_string(),
        "-f".to_string(),
        "image2pipe".to_string(),
        "-vcodec".to_string(),
        "mjpeg".to_string(),
        "-q:v".to_string(),
        "5".to_string(),
        "pipe:1".to_string(),
    ]
}

pub fn validate_rects(rects: &[LogoRect]) -> Result<(), String> {
    if rects.is_empty() {
        return Err("ERR::DELOGO_NO_RECT".to_string());
    }
    // Boxes must sit at least 1px inside the frame edges; ffmpeg's delogo
    // rejects a box that touches the border.
    if rects
        .iter()
        .any(|r| r.x == 0 || r.y == 0 || r.w == 0 || r.h == 0)
    {
        return Err("ERR::DELOGO_INVALID_RECT".to_string());
    }
    Ok(())
}

fn is_mp4(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("mp4"))
        .unwrap_or(false)
}

fn is_same_file(input: &Path, output: &Path) -> bool {
    if let Ok(same) = same_file::is_same_file(input, output) {
        return same;
    }
    let canon_input = std::fs::canonicalize(input).ok();
    // Why: the output may not exist yet, and canonicalize fails on a missing
    // path — resolve its parent directory so the same-file guard still holds.
    let canon_output = std::fs::canonicalize(output).ok().or_else(|| {
        output
            .parent()
            .and_then(|p| std::fs::canonicalize(p).ok())
            .and_then(|p| output.file_name().map(|n| p.join(n)))
    });
    match (canon_input, canon_output) {
        (Some(a), Some(b)) => a == b,
        _ => input == output,
    }
}

static REMOVAL_IN_FLIGHT: AtomicBool = AtomicBool::new(false);

struct RemovalGuard;

impl RemovalGuard {
    fn acquire() -> Result<Self, String> {
        REMOVAL_IN_FLIGHT
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .map(|_| Self)
            .map_err(|_| "ERR::DELOGO_BUSY".to_string())
    }
}

impl Drop for RemovalGuard {
    fn drop(&mut self) {
        REMOVAL_IN_FLIGHT.store(false, Ordering::Release);
    }
}

pub async fn extract_video_frame(
    app: &AppHandle,
    input_path: &str,
    time_sec: f64,
) -> Result<tauri::ipc::Response, String> {
    let bytes =
        extract_video_frame_with_ffmpeg(&get_ffmpeg_path(app), input_path, time_sec).await?;
    Ok(tauri::ipc::Response::new(bytes))
}

pub(crate) async fn extract_video_frame_with_ffmpeg(
    ffmpeg_path: &Path,
    input_path: &str,
    time_sec: f64,
) -> Result<Vec<u8>, String> {
    let input = Path::new(input_path);
    if !input.exists() {
        return Err("ERR::DELOGO_INPUT_NOT_FOUND".to_string());
    }
    if !is_mp4(input) {
        return Err("ERR::DELOGO_UNSUPPORTED_FORMAT".to_string());
    }

    let mut cmd = AsyncCommand::new(ffmpeg_path);
    cmd.args(build_extract_frame_args(input_path, time_sec));

    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let output = cmd
        .output()
        .await
        .map_err(|e| format!("ERR::DELOGO_FRAME_EXTRACT_FAILED: spawn {e}"))?;

    if !output.status.success() || output.stdout.is_empty() {
        return Err(format!(
            "ERR::DELOGO_FRAME_EXTRACT_FAILED\nExit code: {:?}\nstderr: {}",
            output.status.code(),
            String::from_utf8_lossy(&output.stderr)
        ));
    }

    Ok(output.stdout)
}

pub async fn remove_logo(app: &AppHandle, options: &DelogoOptions) -> Result<DelogoResult, String> {
    remove_logo_with_ffmpeg(&get_ffmpeg_path(app), app, options).await
}

// Why: generic over R so tests can pass `tauri::test::mock_app().handle()`.
pub(crate) async fn remove_logo_with_ffmpeg<R: tauri::Runtime>(
    ffmpeg_path: &Path,
    app: &tauri::AppHandle<R>,
    options: &DelogoOptions,
) -> Result<DelogoResult, String> {
    let input_path = Path::new(&options.input_path);
    let output_path = Path::new(&options.output_path);

    if !input_path.exists() {
        return Err("ERR::DELOGO_INPUT_NOT_FOUND".to_string());
    }
    if !is_mp4(input_path) {
        return Err("ERR::DELOGO_UNSUPPORTED_FORMAT".to_string());
    }
    if !is_mp4(output_path) {
        return Err("ERR::DELOGO_UNSUPPORTED_OUTPUT_FORMAT".to_string());
    }
    if is_same_file(input_path, output_path) {
        return Err("ERR::DELOGO_SAME_PATH".to_string());
    }
    validate_rects(&options.rects)?;
    let _removal_guard = RemovalGuard::acquire()?;

    let args = build_remove_logo_args(&options.input_path, &options.rects, &options.output_path);

    let total_duration_sec = probe_duration_sec(ffmpeg_path, &options.input_path).await;

    let mut cmd = AsyncCommand::new(ffmpeg_path);
    cmd.args(&args);

    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("ERR::DELOGO_FFMPEG_FAILED: spawn {e}"))?;

    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| "ERR::DELOGO_FFMPEG_FAILED: no stderr".to_string())?;

    let mut stderr_reader = BufReader::new(stderr);
    let app_for_progress = app.clone();
    let stderr_task = tokio::spawn(async move {
        let mut stderr_lines = String::new();
        let mut line = String::new();
        while stderr_reader.read_line(&mut line).await.unwrap_or(0) > 0 {
            stderr_lines.push_str(&line);

            if let Some(total) = total_duration_sec {
                if total > 0.0 {
                    if let Some(current) = parse_out_time(&line) {
                        let progress = (current / total * 100.0).clamp(0.0, 100.0);
                        let _ = app_for_progress.emit(
                            DELOGO_PROGRESS_EVENT,
                            DelogoProgressPayload {
                                progress,
                                current_time_sec: current,
                                total_duration_sec: total,
                            },
                        );
                    }
                }
            }

            line.clear();
        }
        stderr_lines
    });

    let status = child
        .wait()
        .await
        .map_err(|e| format!("ERR::DELOGO_FFMPEG_FAILED: wait {e}"))?;

    let stderr_output = stderr_task.await.unwrap_or_default();

    if !status.success() {
        return Err(format!(
            "ERR::DELOGO_FFMPEG_FAILED\nExit code: {:?}\nstderr: {}",
            status.code(),
            stderr_output
        ));
    }

    Ok(DelogoResult {
        output_path: options.output_path.clone(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(x: u32, y: u32, w: u32, h: u32) -> LogoRect {
        LogoRect { x, y, w, h }
    }

    #[test]
    fn build_delogo_filter_single_rect() {
        assert_eq!(
            build_delogo_filter(&[rect(60, 936, 384, 84)]),
            "delogo=x=60:y=936:w=384:h=84"
        );
    }

    #[test]
    fn build_delogo_filter_chains_rects_in_order() {
        assert_eq!(
            build_delogo_filter(&[rect(1, 2, 3, 4), rect(5, 6, 7, 8)]),
            "delogo=x=1:y=2:w=3:h=4,delogo=x=5:y=6:w=7:h=8"
        );
    }

    #[test]
    fn build_remove_logo_args_has_filter_encoder_and_progress_flags() {
        let rects = [rect(60, 936, 384, 84)];
        let args = build_remove_logo_args("input.mp4", &rects, "out.mp4");
        let after = |flag: &str| {
            args.iter()
                .position(|a| a == flag)
                .and_then(|i| args.get(i + 1))
                .cloned()
        };
        assert_eq!(
            after("-vf").as_deref(),
            Some(build_delogo_filter(&rects).as_str())
        );
        assert_eq!(after("-i").as_deref(), Some("input.mp4"));
        assert_eq!(args.last().map(String::as_str), Some("out.mp4"));
        for flag in [
            "-nostats",
            "-stats_period",
            "-progress",
            "pipe:2",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "23",
            "-c:a",
            "copy",
            "-y",
        ] {
            assert!(args.iter().any(|a| a == flag), "missing {flag}");
        }
        let nostats = args.iter().position(|a| a == "-nostats").unwrap();
        let input = args.iter().position(|a| a == "-i").unwrap();
        assert!(nostats < input);
    }

    #[test]
    fn build_remove_logo_args_keeps_a_multi_box_filter_in_one_argument() {
        let rects: Vec<LogoRect> = (1..=10).map(|i| rect(i, i, i * 10, i * 10)).collect();
        let args = build_remove_logo_args("input.mp4", &rects, "out.mp4");
        let vf = args.iter().position(|a| a == "-vf").unwrap();
        assert_eq!(args[vf + 1], build_delogo_filter(&rects));
        assert_eq!(args[vf + 1].matches("delogo=").count(), 10);
        assert_eq!(args[vf + 2], "-c:v");
    }

    #[test]
    fn build_extract_frame_args_seeks_before_input() {
        let args = build_extract_frame_args("input.mp4", 12.5);
        assert_eq!(&args[..2], &["-ss".to_string(), "12.500".to_string()]);
        let input = args.iter().position(|a| a == "-i").unwrap();
        assert_eq!(args[input + 1], "input.mp4");
        assert_eq!(args.last().unwrap(), "pipe:1");
        for flag in [
            "-frames:v",
            "1",
            "-f",
            "image2pipe",
            "-vcodec",
            "mjpeg",
            "-q:v",
            "5",
        ] {
            assert!(args.iter().any(|a| a == flag), "missing {flag}");
        }
    }

    #[test]
    fn build_extract_frame_args_clamps_negative_and_non_finite_time() {
        assert_eq!(build_extract_frame_args("in.mp4", -5.0)[1], "0.000");
        assert_eq!(build_extract_frame_args("in.mp4", f64::NAN)[1], "0.000");
    }

    #[test]
    fn validate_rects_rejects_empty_list() {
        assert_eq!(validate_rects(&[]), Err("ERR::DELOGO_NO_RECT".to_string()));
    }

    #[test]
    fn validate_rects_rejects_zero_coordinates_or_size() {
        for r in [
            rect(0, 1, 1, 1),
            rect(1, 0, 1, 1),
            rect(1, 1, 0, 1),
            rect(1, 1, 1, 0),
        ] {
            assert_eq!(
                validate_rects(&[r]),
                Err("ERR::DELOGO_INVALID_RECT".to_string())
            );
        }
    }

    #[test]
    fn validate_rects_accepts_unit_rect() {
        assert_eq!(validate_rects(&[rect(1, 1, 1, 1)]), Ok(()));
    }

    #[test]
    fn deserialize_options_reads_camel_case_rects() {
        let options: DelogoOptions = serde_json::from_str(
            r#"{"inputPath":"a.mp4","outputPath":"b.mp4","rects":[{"x":10,"y":20,"w":30,"h":40}]}"#,
        )
        .unwrap();
        assert_eq!(options.rects[0], rect(10, 20, 30, 40));
    }

    #[test]
    fn is_mp4_checks_extension_case_insensitively() {
        assert!(is_mp4(Path::new("video.mp4")));
        assert!(is_mp4(Path::new("VIDEO.MP4")));
        assert!(!is_mp4(Path::new("video.mkv")));
        assert!(!is_mp4(Path::new("video")));
        assert!(!is_mp4(Path::new("video.mp4.bak")));
    }

    #[cfg(unix)]
    use crate::utils::ffmpeg_probe::write_fake_ffmpeg_executor;
    use serial_test::serial;

    #[test]
    fn is_same_file_detects_hard_links() {
        let dir = tempfile::tempdir().unwrap();
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        let link = dir.path().join("link.mp4");
        std::fs::hard_link(&input, &link).unwrap();
        assert!(is_same_file(&input, &link));
        let other = dir.path().join("other.mp4");
        std::fs::write(&other, b"other").unwrap();
        assert!(!is_same_file(&input, &other));
    }

    #[test]
    #[serial]
    fn removal_guard_rejects_a_second_job_until_released() {
        let first = RemovalGuard::acquire().unwrap();
        assert_eq!(
            RemovalGuard::acquire().err(),
            Some("ERR::DELOGO_BUSY".to_string())
        );
        drop(first);
        assert!(RemovalGuard::acquire().is_ok());
    }

    fn delogo_options(input: &str, output: &str, rects: Vec<LogoRect>) -> DelogoOptions {
        DelogoOptions {
            input_path: input.to_string(),
            output_path: output.to_string(),
            rects,
        }
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn extract_video_frame_with_ffmpeg_returns_stdout_bytes() {
        let dir = tempfile::tempdir().unwrap();
        let ffmpeg = write_fake_ffmpeg_executor(dir.path(), 0, false);
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        let bytes = extract_video_frame_with_ffmpeg(&ffmpeg, &input.to_string_lossy(), 1.0)
            .await
            .unwrap();
        assert_eq!(bytes, b"fake-ffmpeg-jpeg");
    }

    #[cfg(unix)]
    fn write_silent_ffmpeg(dir: &Path) -> std::path::PathBuf {
        let path = dir.join("fake-ffmpeg");
        std::fs::write(&path, "#!/bin/sh\nprintf ''\nexit 0\n").unwrap();
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
        path
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn extract_video_frame_with_ffmpeg_empty_output_is_error() {
        let dir = tempfile::tempdir().unwrap();
        let ffmpeg = write_silent_ffmpeg(dir.path());
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        let err = extract_video_frame_with_ffmpeg(&ffmpeg, &input.to_string_lossy(), 1.0)
            .await
            .unwrap_err();
        assert!(
            err.starts_with("ERR::DELOGO_FRAME_EXTRACT_FAILED"),
            "got: {err}"
        );
    }

    #[tokio::test]
    #[serial]
    async fn extract_video_frame_with_ffmpeg_spawn_failure_maps_to_err_code() {
        let dir = tempfile::tempdir().unwrap();
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        let err = extract_video_frame_with_ffmpeg(
            &dir.path().join("nonexistent-ffmpeg"),
            &input.to_string_lossy(),
            1.0,
        )
        .await
        .unwrap_err();
        assert!(
            err.starts_with("ERR::DELOGO_FRAME_EXTRACT_FAILED: spawn"),
            "got: {err}"
        );
    }

    #[tokio::test]
    async fn extract_video_frame_with_ffmpeg_rejects_missing_and_non_mp4_input() {
        let dir = tempfile::tempdir().unwrap();
        let ffmpeg = dir.path().join("nonexistent-ffmpeg");
        let missing = dir.path().join("missing.mp4");
        assert_eq!(
            extract_video_frame_with_ffmpeg(&ffmpeg, &missing.to_string_lossy(), 1.0)
                .await
                .unwrap_err(),
            "ERR::DELOGO_INPUT_NOT_FOUND"
        );
        let txt = dir.path().join("in.txt");
        std::fs::write(&txt, b"input").unwrap();
        assert_eq!(
            extract_video_frame_with_ffmpeg(&ffmpeg, &txt.to_string_lossy(), 1.0)
                .await
                .unwrap_err(),
            "ERR::DELOGO_UNSUPPORTED_FORMAT"
        );
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn remove_logo_with_ffmpeg_writes_output_on_success() {
        let dir = tempfile::tempdir().unwrap();
        let ffmpeg = write_fake_ffmpeg_executor(dir.path(), 0, false);
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        let output = dir.path().join("out.mp4");
        let app = tauri::test::mock_app();
        let result = remove_logo_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &delogo_options(
                &input.to_string_lossy(),
                &output.to_string_lossy(),
                vec![rect(60, 936, 384, 84)],
            ),
        )
        .await
        .unwrap();
        assert_eq!(result.output_path, output.to_string_lossy());
        assert_eq!(std::fs::read(&output).unwrap(), b"fake-ffmpeg-output\n");
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn remove_logo_with_ffmpeg_emits_progress_against_the_probed_duration() {
        use std::sync::Arc;
        use tauri::Listener;
        let dir = tempfile::tempdir().unwrap();
        let ffmpeg = write_fake_ffmpeg_executor(dir.path(), 0, false);
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        let output = dir.path().join("out.mp4");
        let app = tauri::test::mock_app();
        let events = Arc::new(std::sync::Mutex::new(Vec::new()));
        app.listen(DELOGO_PROGRESS_EVENT, {
            let events = events.clone();
            move |event| {
                events
                    .lock()
                    .unwrap()
                    .push(serde_json::from_str::<serde_json::Value>(event.payload()).unwrap());
            }
        });

        remove_logo_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &delogo_options(
                &input.to_string_lossy(),
                &output.to_string_lossy(),
                vec![rect(60, 936, 384, 84)],
            ),
        )
        .await
        .unwrap();

        let events = events.lock().unwrap();
        assert_eq!(events.len(), 1);
        assert_eq!(events[0]["currentTimeSec"], 1.0);
        assert_eq!(events[0]["totalDurationSec"], 60.0);
        assert!((events[0]["progress"].as_f64().unwrap() - 100.0 / 60.0).abs() < 1e-9);
    }

    #[cfg(unix)]
    #[tokio::test]
    #[serial]
    async fn remove_logo_with_ffmpeg_maps_failure_to_err_code() {
        let dir = tempfile::tempdir().unwrap();
        let ffmpeg = write_fake_ffmpeg_executor(dir.path(), 1, false);
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        let output = dir.path().join("out.mp4");
        let app = tauri::test::mock_app();
        let err = remove_logo_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &delogo_options(
                &input.to_string_lossy(),
                &output.to_string_lossy(),
                vec![rect(60, 936, 384, 84)],
            ),
        )
        .await
        .unwrap_err();
        assert!(err.starts_with("ERR::DELOGO_FFMPEG_FAILED"), "got: {err}");
    }

    #[tokio::test]
    #[serial]
    async fn remove_logo_with_ffmpeg_spawn_failure_maps_to_err_code() {
        let dir = tempfile::tempdir().unwrap();
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        let output = dir.path().join("out.mp4");
        let app = tauri::test::mock_app();
        let err = remove_logo_with_ffmpeg(
            &dir.path().join("nonexistent-ffmpeg"),
            app.handle(),
            &delogo_options(
                &input.to_string_lossy(),
                &output.to_string_lossy(),
                vec![rect(60, 936, 384, 84)],
            ),
        )
        .await
        .unwrap_err();
        assert!(
            err.starts_with("ERR::DELOGO_FFMPEG_FAILED: spawn"),
            "got: {err}"
        );
    }

    #[tokio::test]
    async fn remove_logo_validation_runs_before_spawn() {
        let dir = tempfile::tempdir().unwrap();
        let ffmpeg = dir.path().join("nonexistent-ffmpeg");
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        let txt = dir.path().join("in.txt");
        std::fs::write(&txt, b"input").unwrap();
        let out_txt = dir.path().join("out.txt");
        let output = dir.path().join("out.mp4");
        let good = || vec![rect(60, 936, 384, 84)];
        let app = tauri::test::mock_app();
        let run = |options: DelogoOptions| {
            let ffmpeg = ffmpeg.clone();
            let app = app.handle().clone();
            async move { remove_logo_with_ffmpeg(&ffmpeg, &app, &options).await }
        };

        let missing = dir.path().join("missing.mp4");
        assert!(run(delogo_options(
            &missing.to_string_lossy(),
            &output.to_string_lossy(),
            good()
        ))
        .await
        .unwrap_err()
        .starts_with("ERR::DELOGO_INPUT_NOT_FOUND"));
        assert!(run(delogo_options(
            &txt.to_string_lossy(),
            &output.to_string_lossy(),
            good()
        ))
        .await
        .unwrap_err()
        .starts_with("ERR::DELOGO_UNSUPPORTED_FORMAT"));
        assert!(run(delogo_options(
            &input.to_string_lossy(),
            &out_txt.to_string_lossy(),
            good()
        ))
        .await
        .unwrap_err()
        .starts_with("ERR::DELOGO_UNSUPPORTED_OUTPUT_FORMAT"));
        assert!(run(delogo_options(
            &input.to_string_lossy(),
            &input.to_string_lossy(),
            good()
        ))
        .await
        .unwrap_err()
        .starts_with("ERR::DELOGO_SAME_PATH"));
        assert!(run(delogo_options(
            &input.to_string_lossy(),
            &output.to_string_lossy(),
            vec![]
        ))
        .await
        .unwrap_err()
        .starts_with("ERR::DELOGO_NO_RECT"));
        assert!(run(delogo_options(
            &input.to_string_lossy(),
            &output.to_string_lossy(),
            vec![rect(0, 10, 10, 10)]
        ))
        .await
        .unwrap_err()
        .starts_with("ERR::DELOGO_INVALID_RECT"));
    }

    #[tokio::test]
    #[serial]
    async fn remove_logo_rejects_the_input_reached_through_another_path_spelling() {
        let dir = tempfile::tempdir().unwrap();
        let ffmpeg = dir.path().join("nonexistent-ffmpeg");
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        std::fs::create_dir(dir.path().join("sub")).unwrap();
        let aliased = dir.path().join("sub").join("..").join("in.mp4");
        assert_ne!(aliased, input);
        let app = tauri::test::mock_app();
        let err = remove_logo_with_ffmpeg(
            &ffmpeg,
            app.handle(),
            &delogo_options(
                &input.to_string_lossy(),
                &aliased.to_string_lossy(),
                vec![rect(60, 936, 384, 84)],
            ),
        )
        .await
        .unwrap_err();
        assert_eq!(err, "ERR::DELOGO_SAME_PATH");
    }

    #[tokio::test]
    #[serial]
    async fn remove_logo_validation_reports_file_guards_before_rect_errors() {
        let dir = tempfile::tempdir().unwrap();
        let ffmpeg = dir.path().join("nonexistent-ffmpeg");
        let input = dir.path().join("in.mp4");
        std::fs::write(&input, b"input").unwrap();
        let out_txt = dir.path().join("out.txt");
        let app = tauri::test::mock_app();
        let run = |output: &str, rects: Vec<LogoRect>| {
            let ffmpeg = ffmpeg.clone();
            let app = app.handle().clone();
            let options = delogo_options(&input.to_string_lossy(), output, rects);
            async move { remove_logo_with_ffmpeg(&ffmpeg, &app, &options).await }
        };
        let malformed = || vec![rect(0, 0, 0, 0)];

        let err = run(&out_txt.to_string_lossy(), vec![]).await.unwrap_err();
        assert!(
            err.starts_with("ERR::DELOGO_UNSUPPORTED_OUTPUT_FORMAT"),
            "got: {err}"
        );
        let err = run(&input.to_string_lossy(), malformed())
            .await
            .unwrap_err();
        assert!(err.starts_with("ERR::DELOGO_SAME_PATH"), "got: {err}");
        let err = run(&dir.path().join("out.mp4").to_string_lossy(), malformed())
            .await
            .unwrap_err();
        assert!(err.starts_with("ERR::DELOGO_INVALID_RECT"), "got: {err}");
    }
}
