use std::process::Stdio;
use std::time::Duration;
use std::{
    fs,
    path::{Path, PathBuf},
};
use tokio::process::Command as AsyncCommand;
use tokio_util::sync::CancellationToken;

pub(crate) const COVER_FETCH_TIMEOUT_SECS: u64 = 15;
pub(crate) const COVER_MAX_BYTES: usize = 8 * 1024 * 1024;
const COVER_NORMALIZE_TIMEOUT_SECS: u64 = 20;

pub(crate) fn cover_paths(lib_path: &Path, download_id: &str) -> (PathBuf, PathBuf) {
    (
        lib_path.join(format!("temp_cover_{download_id}.bin")),
        lib_path.join(format!("temp_cover_{download_id}.jpg")),
    )
}

pub(crate) async fn fetch_cover(client: &reqwest::Client, url: &str) -> Result<Vec<u8>, String> {
    let mut response = client
        .get(url)
        .timeout(Duration::from_secs(COVER_FETCH_TIMEOUT_SECS))
        .send()
        .await
        .map_err(|e| format!("cover request failed: {e}"))?
        .error_for_status()
        .map_err(|e| format!("cover request failed: {e}"))?;
    let is_image = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|content_type| content_type.to_ascii_lowercase().starts_with("image/"));
    if !is_image {
        return Err("cover response is not an image".to_string());
    }
    let mut body: Vec<u8> = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| format!("failed to read cover body: {e}"))?
    {
        if body.len().saturating_add(chunk.len()) > COVER_MAX_BYTES {
            return Err(format!("cover exceeds {COVER_MAX_BYTES} bytes"));
        }
        body.extend_from_slice(&chunk);
    }
    Ok(body)
}

// Why: the merge embeds the produced file as an MP4 attached_pic (covr)
// stream, and the MP4 muxer accepts only a few still-image codecs there
// (JPEG/PNG; e.g. WebP is rejected), so whatever `image/*` bytes fetch_cover
// returned are re-encoded to a single MJPEG frame instead of embedded as-is.
// Consumed by attach_tags (-disposition:v:1 attached_pic) in
// src-tauri/src/handlers/ffmpeg.rs.
pub(crate) async fn normalize_cover(
    ffmpeg_path: &Path,
    raw_path: &Path,
    out_path: &Path,
) -> Result<(), String> {
    let to_str_err = || "Invalid path".to_string();
    let raw = raw_path.to_str().ok_or_else(to_str_err)?;
    let out = out_path.to_str().ok_or_else(to_str_err)?;

    let mut cmd = AsyncCommand::new(ffmpeg_path);
    cmd.args([
        "-v",
        "error",
        "-y",
        "-i",
        raw,
        "-frames:v",
        "1",
        "-an",
        "-c:v",
        "mjpeg",
        "-q:v",
        "2",
        out,
    ])
    .stdin(Stdio::null())
    .stdout(Stdio::null())
    .stderr(Stdio::null())
    .kill_on_drop(true);

    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let outcome = tokio::time::timeout(
        Duration::from_secs(COVER_NORMALIZE_TIMEOUT_SECS),
        cmd.status(),
    )
    .await
    .map_err(|_| "cover normalization timed out".to_string())
    .and_then(|status| status.map_err(|e| format!("failed to spawn ffmpeg: {e}")));

    match outcome {
        Ok(status) if status.success() => Ok(()),
        Ok(status) => Err(format!("cover normalization failed: {status}")),
        Err(e) => Err(e),
    }
    .inspect_err(|_| {
        let _ = fs::remove_file(out_path);
    })
}

pub(crate) async fn prepare_cover(
    ffmpeg_path: &Path,
    client: &reqwest::Client,
    url: &str,
    lib_path: &Path,
    download_id: &str,
    cancel_token: &CancellationToken,
) -> Result<Option<PathBuf>, String> {
    let (raw_path, jpg_path) = cover_paths(lib_path, download_id);

    let bytes = tokio::select! {
        biased;
        _ = cancel_token.cancelled() => return Err("ERR::CANCELLED".to_string()),
        bytes = fetch_cover(client, url) => bytes,
    };
    let bytes = match bytes {
        Ok(bytes) => bytes,
        Err(e) => {
            log::warn!("[BE] embed metadata: cover skipped: {e}");
            return Ok(None);
        }
    };

    let normalized = match tokio::fs::write(&raw_path, &bytes).await {
        Ok(()) => tokio::select! {
            biased;
            _ = cancel_token.cancelled() => {
                let _ = tokio::fs::remove_file(&jpg_path).await;
                Err("ERR::CANCELLED".to_string())
            }
            result = normalize_cover(ffmpeg_path, &raw_path, &jpg_path) => result,
        },
        Err(e) => Err(format!("failed to write cover: {e}")),
    };
    let _ = tokio::fs::remove_file(&raw_path).await;
    match normalized {
        Ok(()) => Ok(Some(jpg_path)),
        Err(e) if e == "ERR::CANCELLED" => Err(e),
        Err(e) => {
            log::warn!("[BE] embed metadata: cover skipped: {e}");
            Ok(None)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    fn write_ffmpeg_script(root: &Path, script: &str) -> PathBuf {
        let bin = root.join("ffmpeg");
        std::fs::create_dir_all(bin.parent().unwrap()).unwrap();
        std::fs::write(&bin, script).unwrap();
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o755)).unwrap();
        bin
    }

    async fn mount_cover(
        server: &wiremock::MockServer,
        status: u16,
        content_type: &str,
        body: Vec<u8>,
    ) {
        wiremock::Mock::given(wiremock::matchers::method("GET"))
            .respond_with(
                wiremock::ResponseTemplate::new(status)
                    .insert_header("Content-Type", content_type)
                    .set_body_bytes(body),
            )
            .mount(server)
            .await;
    }

    #[tokio::test]
    async fn fetch_cover_accepts_image_without_referer() {
        let server = wiremock::MockServer::start().await;
        mount_cover(&server, 200, "image/jpeg", b"jpg-bytes".to_vec()).await;

        let bytes = fetch_cover(&reqwest::Client::new(), &format!("{}/c.jpg", server.uri()))
            .await
            .unwrap();

        assert_eq!(bytes, b"jpg-bytes");
        let requests = server.received_requests().await.unwrap();
        assert!(requests[0].headers.get("referer").is_none());
    }

    #[tokio::test]
    async fn fetch_cover_rejects_non_image_and_error_status() {
        let html = wiremock::MockServer::start().await;
        mount_cover(&html, 200, "text/html", b"<html>".to_vec()).await;
        let forbidden = wiremock::MockServer::start().await;
        mount_cover(&forbidden, 403, "image/jpeg", b"no".to_vec()).await;
        let client = reqwest::Client::new();

        assert!(fetch_cover(&client, &format!("{}/c.jpg", html.uri()))
            .await
            .is_err());
        assert!(fetch_cover(&client, &format!("{}/c.jpg", forbidden.uri()))
            .await
            .is_err());
    }

    #[tokio::test]
    async fn fetch_cover_rejects_oversized_body() {
        let server = wiremock::MockServer::start().await;
        mount_cover(&server, 200, "image/jpeg", vec![0u8; COVER_MAX_BYTES + 1]).await;

        assert!(
            fetch_cover(&reqwest::Client::new(), &format!("{}/c.jpg", server.uri()))
                .await
                .is_err()
        );
    }

    #[cfg(unix)]
    const NORMALIZE_OK_SCRIPT: &str =
        "#!/bin/sh\nfor a in \"$@\"; do out=$a; done\necho jpg > \"$out\"\nexit 0\n";

    #[cfg(unix)]
    #[tokio::test]
    async fn normalize_cover_writes_output() {
        let tmp = tempfile::tempdir().unwrap();
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), NORMALIZE_OK_SCRIPT);
        let raw = tmp.path().join("raw.bin");
        let out = tmp.path().join("out.jpg");
        std::fs::write(&raw, b"raw").unwrap();

        normalize_cover(&ffmpeg, &raw, &out).await.unwrap();

        assert!(out.is_file());
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn normalize_cover_failure_removes_partial_output() {
        let tmp = tempfile::tempdir().unwrap();
        let ffmpeg = write_ffmpeg_script(
            &tmp.path().join("ff"),
            "#!/bin/sh\nfor a in \"$@\"; do out=$a; done\necho partial > \"$out\"\nexit 1\n",
        );
        let raw = tmp.path().join("raw.bin");
        let out = tmp.path().join("out.jpg");
        std::fs::write(&raw, b"raw").unwrap();

        assert!(normalize_cover(&ffmpeg, &raw, &out).await.is_err());
        assert!(!out.exists());
    }

    #[cfg(unix)]
    fn spawn_marker_script(marker: &Path) -> String {
        format!("#!/bin/sh\ntouch {}\nexit 0\n", marker.display())
    }

    #[cfg(unix)]
    fn cover_leftovers(lib: &Path) -> Vec<String> {
        std::fs::read_dir(lib)
            .unwrap()
            .flatten()
            .map(|entry| entry.file_name().to_string_lossy().into_owned())
            .filter(|name| name.starts_with("temp_cover_"))
            .collect()
    }

    #[cfg(unix)]
    async fn prepare_cover_from(
        server: &wiremock::MockServer,
        ffmpeg: &Path,
        lib: &Path,
        cancel_token: &CancellationToken,
    ) -> Result<Option<PathBuf>, String> {
        prepare_cover(
            ffmpeg,
            &reqwest::Client::new(),
            &format!("{}/c.jpg", server.uri()),
            lib,
            "dl-1",
            cancel_token,
        )
        .await
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn prepare_cover_success_removes_raw_bytes() {
        let server = wiremock::MockServer::start().await;
        mount_cover(&server, 200, "image/jpeg", b"jpg-bytes".to_vec()).await;
        let tmp = tempfile::tempdir().unwrap();
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), NORMALIZE_OK_SCRIPT);
        let lib = tmp.path().join("lib");
        std::fs::create_dir_all(&lib).unwrap();

        let jpg = prepare_cover_from(&server, &ffmpeg, &lib, &CancellationToken::new())
            .await
            .unwrap()
            .unwrap();

        assert_eq!(jpg, cover_paths(&lib, "dl-1").1);
        assert!(jpg.is_file());
        assert!(!cover_paths(&lib, "dl-1").0.exists());
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn prepare_cover_fetch_failure_returns_none_and_cleans_up() {
        let server = wiremock::MockServer::start().await;
        mount_cover(&server, 403, "text/html", b"forbidden".to_vec()).await;
        let tmp = tempfile::tempdir().unwrap();
        let marker = tmp.path().join("spawned");
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), &spawn_marker_script(&marker));
        let lib = tmp.path().join("lib");
        std::fs::create_dir_all(&lib).unwrap();

        let cover = prepare_cover_from(&server, &ffmpeg, &lib, &CancellationToken::new())
            .await
            .unwrap();

        assert_eq!(cover, None);
        assert!(!marker.exists());
        assert!(cover_leftovers(&lib).is_empty());
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn prepare_cover_normalize_failure_returns_none_and_cleans_up() {
        let server = wiremock::MockServer::start().await;
        mount_cover(&server, 200, "image/jpeg", b"jpg-bytes".to_vec()).await;
        let tmp = tempfile::tempdir().unwrap();
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), "#!/bin/sh\nexit 1\n");
        let lib = tmp.path().join("lib");
        std::fs::create_dir_all(&lib).unwrap();

        let cover = prepare_cover_from(&server, &ffmpeg, &lib, &CancellationToken::new())
            .await
            .unwrap();

        assert_eq!(cover, None);
        assert!(cover_leftovers(&lib).is_empty());
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn prepare_cover_cancelled_returns_cancelled_without_spawn() {
        let server = wiremock::MockServer::start().await;
        mount_cover(&server, 200, "image/jpeg", b"jpg-bytes".to_vec()).await;
        let tmp = tempfile::tempdir().unwrap();
        let marker = tmp.path().join("spawned");
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), &spawn_marker_script(&marker));
        let lib = tmp.path().join("lib");
        std::fs::create_dir_all(&lib).unwrap();
        let token = CancellationToken::new();
        token.cancel();

        let err = prepare_cover_from(&server, &ffmpeg, &lib, &token)
            .await
            .unwrap_err();

        assert_eq!(err, "ERR::CANCELLED");
        assert!(!marker.exists());
        assert!(cover_leftovers(&lib).is_empty());
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn prepare_cover_cancelled_mid_fetch_aborts_without_spawn() {
        let server = wiremock::MockServer::start().await;
        wiremock::Mock::given(wiremock::matchers::method("GET"))
            .respond_with(
                wiremock::ResponseTemplate::new(200)
                    .insert_header("Content-Type", "image/jpeg")
                    .set_body_bytes(b"jpg-bytes".to_vec())
                    .set_delay(Duration::from_secs(3600)),
            )
            .mount(&server)
            .await;
        let tmp = tempfile::tempdir().unwrap();
        let marker = tmp.path().join("spawned");
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), &spawn_marker_script(&marker));
        let lib = tmp.path().join("lib");
        std::fs::create_dir_all(&lib).unwrap();
        let token = CancellationToken::new();
        let cancel_later = token.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(100)).await;
            cancel_later.cancel();
        });

        let err = tokio::time::timeout(
            Duration::from_secs(30),
            prepare_cover_from(&server, &ffmpeg, &lib, &token),
        )
        .await
        .expect("a cancel must not wait for the in-flight cover fetch")
        .unwrap_err();

        assert_eq!(err, "ERR::CANCELLED");
        assert!(
            !server.received_requests().await.unwrap().is_empty(),
            "the cancel must interrupt an in-flight fetch"
        );
        assert!(!marker.exists());
        assert!(cover_leftovers(&lib).is_empty());
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn cancel_during_normalization_stops_ffmpeg_and_reports_cancelled() {
        let server = wiremock::MockServer::start().await;
        mount_cover(&server, 200, "image/jpeg", b"jpg-bytes".to_vec()).await;
        let tmp = tempfile::tempdir().unwrap();
        let ffmpeg = write_ffmpeg_script(&tmp.path().join("ff"), "#!/bin/sh\nexec sleep 30\n");
        let lib = tmp.path().join("lib");
        std::fs::create_dir_all(&lib).unwrap();
        let token = CancellationToken::new();
        let cancel_later = token.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(200)).await;
            cancel_later.cancel();
        });

        let err = tokio::time::timeout(
            Duration::from_secs(15),
            prepare_cover_from(&server, &ffmpeg, &lib, &token),
        )
        .await
        .expect("a cancel must not wait for the normalization to finish")
        .unwrap_err();

        assert_eq!(err, "ERR::CANCELLED");
        assert!(cover_leftovers(&lib).is_empty());
    }
}
