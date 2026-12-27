//! Tauri Command Handlers
//!
//! Organized by functionality:
//! - **bilibili**: Video info retrieval and download operations
//! - **cleanup**: Orphaned temp file cleanup on app init
//! - **concurrency**: Semaphore management for parallel downloads
//! - **concat**: Local MP4 file concatenation via ffmpeg concat demuxer
//! - **cookie**: Firefox cookie extraction and caching
//! - **delogo**: Local MP4 logo/watermark removal via ffmpeg delogo filter
//! - **favorites**: Bilibili favorite folder and video retrieval
//! - **ffmpeg**: Binary validation and installation, A/V merging
//! - **gif**: Local MP4 to GIF/WebM animation generation
//! - **github**: GitHub API integration (repository info)
//! - **playlists**: 合集 / 系列 (collection and series) list retrieval
//! - **preview_embed**: Official-player in-window preview overlay webview + session cookie injection
//! - **settings**: Application settings persistence
//! - **trim**: Local MP4 file trimming via ffmpeg stream copy
//! - **updater**: GitHub release notes fetching
pub mod audio;
pub mod bilibili;
pub mod cleanup;
pub mod concat;
pub mod concurrency;
pub mod cookie;
pub mod cover;
pub mod delogo;
pub mod favorites;
pub mod ffmpeg;
pub mod gif;
pub mod github;
pub mod history_session;
pub mod init;
pub mod manual_login;
pub mod playlists;
pub mod preview_embed;
pub mod qr_login;
pub mod resolution;
pub mod rotation;
pub mod settings;
pub mod trim;
pub mod updater;
