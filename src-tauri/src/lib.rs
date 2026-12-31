//! Bilibili Downloader GUI - Core Library Module
//!
//! This module provides the core functionality for a Tauri-based desktop application
//! that downloads videos from Bilibili. It handles video information retrieval,
//! downloads, cookie management, ffmpeg integration, and user settings.

// Why: enables `#[coverage(off)]` on OS-native glue that cannot run
// headlessly (window creation, monitor queries — see src/window.rs). The
// `coverage` cfg is set by cargo-llvm-cov itself (on by default since
// 0.1.2; see its --no-cfg-coverage opt-out) in the ci.yml coverage job;
// stable builds never see the feature gate (issue #646 policy 4).
#![cfg_attr(coverage, feature(coverage_attribute))]

use std::path::PathBuf;
use std::sync::Arc;

use tauri::AppHandle;
use tauri::Manager;

use crate::handlers::audio;
use crate::handlers::bilibili;
use crate::handlers::cleanup;
use crate::handlers::concat;
use crate::handlers::cookie;
use crate::handlers::delogo;
use crate::handlers::favorites;
use crate::handlers::ffmpeg;
use crate::handlers::gif;
use crate::handlers::github;
use crate::handlers::init;
use crate::handlers::playlists;
use crate::handlers::qr_login;
use crate::handlers::resolution;
use crate::handlers::rotation;
use crate::handlers::settings;
use crate::handlers::trim;
use crate::handlers::updater;
use crate::models::cookie::CookieCache;
#[cfg(debug_assertions)]
use crate::models::cookie::SimulateLogoutFlag;
use crate::models::frontend_dto::FavoriteFolder;
use crate::models::frontend_dto::FavoriteVideoListResponse;
use crate::models::frontend_dto::Playlist;
use crate::models::frontend_dto::PlaylistRef;
use crate::models::frontend_dto::Quality;
use crate::models::frontend_dto::SearchFilters;
use crate::models::frontend_dto::SpacePage;
use crate::models::frontend_dto::SubtitleDto;
use crate::models::frontend_dto::User;
use crate::models::frontend_dto::Video;
use crate::models::history::HistoryEntry;
use crate::models::history::HistoryFilters;
use crate::models::qr_login::CookieRefreshInfo;
use crate::models::qr_login::LoginMethod;
use crate::models::qr_login::LoginState;
use crate::models::qr_login::QrCodeResult;
use crate::models::qr_login::QrPollResult;
use crate::models::qr_login::Session;
use crate::models::search_history::SearchHistoryEntry;
use crate::models::settings::Language;
use crate::models::settings::Settings;
use crate::models::settings::UiTheme;
use crate::store::HistoryStore;
use crate::store::SearchHistoryStore;

pub mod constants;
pub mod emits;
pub mod handlers;
pub mod menu;
pub mod models;
pub mod store;
pub mod tray;
pub mod utils;
pub mod window;
pub use utils::wbi;

/// Initializes and runs the Tauri application.
///
/// This function configures the Tauri application with necessary plugins,
/// registers all Tauri commands, and performs initial setup including:
/// - Logging plugin initialization with rotation and TTL cleanup
/// - Cookie cache initialization
/// - Developer tools activation in debug mode
/// - Window state restoration in release mode
///
/// # Registered Tauri Commands
///
/// **FFmpeg Management:**
/// - `validate_ffmpeg`: Validates ffmpeg installation
/// - `install_ffmpeg`: Downloads and installs ffmpeg binary
///
/// **Cookie & Authentication:**
/// - `get_cookie`: Retrieves cookies from Firefox
/// - `generate_qr_code`: Generates QR code for login
/// - `poll_qr_status`: Polls QR code login status
/// - `qr_logout`: Logs out by clearing stored session and cookies
/// - `set_login_method`: Sets the preferred login method
/// - `get_login_method`: Gets the current login method preference
/// - `get_login_state`: Gets the current login state
/// - `load_qr_session`: Loads stored QR session on startup
/// - `check_cookie_refresh`: Checks if cookie refresh is needed
/// - `refresh_cookie`: Refreshes the cookie using stored refresh token
///
/// **User & Video Information:**
/// - `fetch_user`: Fetches user information from Bilibili
/// - `fetch_video_info`: Retrieves video metadata
/// - `fetch_bangumi_info`: Retrieves bangumi episode metadata
/// - `fetch_subtitles_for_part`: Fetches subtitles for a video part
/// - `fetch_part_qualities`: Fetches video/audio qualities for a part
/// - `fetch_bangumi_part_qualities`: Fetches qualities for a bangumi part
/// - `expand_short_url`: Expands b23.tv short URLs to full URLs
///
/// **Downloads:**
/// - `download_video`: Downloads a video with specified quality
/// - `cancel_download`: Cancels a specific download by ID
/// - `cancel_all_downloads`: Cancels all active downloads
/// - `cleanup_temp_files`: Cleans up orphaned temporary files
/// - `trim_video`: Losslessly trims a local MP4 file by start/end time
///
/// **Favorites & History:**
/// - `fetch_favorite_folders`: Fetches all favorite folders
/// - `fetch_video_favorite_folders`: Fetches folders with per-video fav state
/// - `fetch_favorited_video_ids`: Lists the avids of every favorited video
/// - `deal_favorite`: Adds/removes a video to/from favorite folders
/// - `remove_favorite_videos`: Removes videos from a favorite folder
/// - `fetch_favorite_videos`: Fetches videos from a favorite folder
/// - `fetch_watch_history`: Fetches user watch history with pagination
/// - `search_videos`: Keyword search over bilibili videos (no login required)
/// - `fetch_popular_videos`: Popular video feed for the search page's entry
///   view (no login required)
/// - `get_history`: Retrieves all download history entries
/// - `add_history_entry`: Adds a new history entry
/// - `remove_history_entry`: Removes a history entry by ID
/// - `clear_history`: Clears all history entries
/// - `search_history`: Searches history with filters
/// - `export_history`: Exports history in JSON or CSV format
///
/// **Settings & Paths:**
/// - `get_settings`: Retrieves application settings
/// - `patch_settings`: Partially updates application settings (field patch)
/// - `update_lib_path`: Updates library storage path and moves ffmpeg
/// - `get_current_lib_path`: Returns the current library path
///
/// **File Operations:**
/// - `reveal_in_folder`: Reveals a file in the system file manager
/// - `open_file`: Opens a file with the default application
///
/// **GitHub Integration:**
/// - `get_release_notes`: Fetches release notes from GitHub API
/// - `get_repo_stars`: Fetches star count for a GitHub repository
///
/// **Development Only (debug builds):**
/// - `set_simulate_logout`: Toggles simulate logout flag for testing
/// - `tauri-plugin-webdriver`: WebDriver automation support for E2E testing
/// - `tauri-plugin-mcp-bridge`: MCP bridge for AI tool integration during development
///
/// # Panics
///
/// Panics if the Tauri application fails to run.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Setup panic hook to log unexpected errors before termination
    crate::utils::error_handler::setup_panic_hook();

    // Build Tauri builder with plugins
    // Window state plugin is only enabled in release builds to prevent
    // window position restoration during development
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        // Single instance is now ENABLED: in-app parallel part downloads
        // (maxConcurrentDownloads) replaced the dual-instance workaround
        // for parallelism (issue #560's escape hatch). A second launch
        // shows and focuses the existing window and exits. The cross-process safety
        // layers (locked_json stores, output reservation, update lock)
        // stay as defense-in-depth for side-by-side installs with
        // different bundle identifiers.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            tray::show_main_window(app);
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_notification::init())
        // Note: tauri-plugin-store is intentionally NOT registered anymore
        // (issue #560): its in-memory cache hides writes made by other app
        // processes and its save() is a plain non-atomic fs::write. All four
        // JSON stores (history/settings/login_state/window-state) go through
        // utils::locked_json instead — do not re-add the plugin.
        .invoke_handler(tauri::generate_handler![
            validate_ffmpeg,
            install_ffmpeg,
            get_cookie,
            open_macos_privacy_settings,
            fetch_user,
            fetch_video_info,
            fetch_bangumi_info,
            fetch_subtitles_for_part,
            export_subtitle,
            fetch_part_qualities,
            fetch_bangumi_part_qualities,
            download_video,
            cancel_download,
            cancel_all_downloads,
            get_settings,
            patch_settings,
            update_lib_path,
            get_current_lib_path,
            get_app_info,
            get_history,
            add_history_entry,
            remove_history_entry,
            clear_history,
            search_history,
            export_history,
            reveal_in_folder,
            reveal_log_file,
            open_file,
            get_release_notes,
            begin_update_session,
            get_all_release_notes,
            get_repo_stars,
            fetch_favorite_folders,
            fetch_video_favorite_folders,
            fetch_favorited_video_ids,
            deal_favorite,
            remove_favorite_videos,
            fetch_favorite_videos,
            fetch_playlist,
            fetch_space_page,
            fetch_watch_history,
            search_videos,
            search_suggest,
            fetch_popular_videos,
            fetch_home_recommendations,
            search_trending,
            get_search_history,
            record_search,
            remove_search_history_entry,
            clear_search_history,
            expand_short_url,
            handlers::preview_embed::open_preview_player,
            handlers::preview_embed::sync_preview_player,
            handlers::preview_embed::pause_preview_player,
            handlers::preview_embed::close_preview_player,
            cleanup_temp_files,
            trim_video,
            rotate_video,
            concat_videos,
            extract_audio,
            probe_audio_bitrate,
            extract_resolution,
            probe_video_resolution,
            generate_animation,
            extract_video_frame,
            probe_video_duration,
            remove_logo,
            generate_qr_code,
            poll_qr_status,
            qr_logout,
            apply_manual_cookie,
            set_login_method,
            get_login_method,
            get_login_state,
            load_qr_session,
            check_cookie_refresh,
            refresh_cookie,
            window::show_splash,
            window::show_main,
            window::finish_splash,
            init::initialize,
            init::get_init_result,
            #[cfg(debug_assertions)]
            set_simulate_logout,
            #[cfg(debug_assertions)]
            tray::request_main_window_close,
        ])
        // Use `_app` because `app` causes build failure outside dev environment
        .setup(|app| {
            // Register debug-only plugins
            #[cfg(debug_assertions)]
            {
                app.handle()
                    .plugin(tauri_plugin_webdriver::init())
                    .expect("Failed to register webdriver plugin");
                // CAUTION: bind loopback only. The plugin's default 0.0.0.0 bind
                // triggers a Windows Firewall prompt on every `tauri dev` launch
                // (per-exe-path, so each worktree re-prompts). The MCP client
                // connects from the same machine, so loopback is sufficient.
                app.handle()
                    .plugin(tauri_plugin_mcp_bridge::init_with_config(
                        tauri_plugin_mcp_bridge::Config::localhost_only(),
                    ))
                    .expect("Failed to register mcp-bridge plugin");
            }

            // Initialize init result store early so setup can populate settings
            // into it right below (read by the main window via get_init_result).
            app.manage(std::sync::Mutex::new(init::InitResult::default()));

            // Read settings before creating the splash window so the splash can
            // render labels in the user's language from the first frame (the
            // language is passed via the splash URL). Why block_on: setup is
            // synchronous but get_settings is async; this adds only a few ms
            // (reading the settings store) and runs before the splash appears.
            let first_run = !crate::utils::paths::get_settings_path(app.handle()).exists();
            let settings = tauri::async_runtime::block_on(async {
                crate::handlers::settings::get_settings(app.handle())
                    .await
                    .ok()
            });
            let window_theme = settings
                .as_ref()
                .and_then(|s| s.theme.clone())
                .map(|t| match t {
                    UiTheme::Dark => tauri::Theme::Dark,
                    UiTheme::Light => tauri::Theme::Light,
                });
            let language = settings.as_ref().map(|s| {
                match s.language {
                    Language::En => "en",
                    Language::Ja => "ja",
                    Language::Fr => "fr",
                    Language::Es => "es",
                    Language::Zh => "zh",
                    Language::Ko => "ko",
                }
                .to_string()
            });
            // Mirror of the theme param convention: only non-default
            // presets reach the splash URL; a missing param means
            // bilibili on the frontend.
            let splash_preset = Settings::splash_preset(&settings);

            // Seed the aggregate speed limiter from persisted settings
            // (issue #421) so downloads started before the settings page is
            // ever opened are still capped. Later saves flow through
            // patch_settings, which re-syncs this cell live.
            crate::handlers::concurrency::DOWNLOAD_SPEED_LIMITER
                .set_bps(Settings::resolve_download_speed_limit_bps(&settings));

            // Seed InitResult before opening any windows. initialize refreshes
            // it after first-run language selection, before FFmpeg setup.
            if let Some(ref s) = settings {
                if let Some(state) = app.try_state::<std::sync::Mutex<init::InitResult>>() {
                    if let Ok(mut guard) = state.lock() {
                        guard.settings = Some(s.clone());
                    }
                }
            }

            // Idempotency flag for the `initialize` command. It can be called
            // from both the splash window and the main window (E2E mode), so
            // this guarantees the heavy init runs at most once per process.
            app.manage(std::sync::atomic::AtomicBool::new(false));

            // Why hoisted out of the E2E branch below: the splash-keeping
            // first-run route (issue #977) never enters it, and the policy
            // must precede window creation on both routes.
            // Local E2E background mode (E2E_BACKGROUND, macOS): an
            // Accessory app can never be activated, so nothing — not
            // even a stray set_focus — steals keyboard/menu-bar focus
            // from the developer's foreground app. Must run before any
            // window is created.
            #[cfg(target_os = "macos")]
            if crate::handlers::qr_login::is_e2e_testing() && window::is_e2e_background() {
                app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            }

            if crate::handlers::qr_login::is_e2e_testing() && !window::e2e_keeps_splash(first_run) {
                // E2E mode: skip the standalone splash window. tauri-plugin-
                // webdriver v0.2 pins the WebDriver session to whichever window
                // exists at session creation and never switches when that
                // window is later closed, so the 2-window splash→main handoff
                // (finish_splash closing the splash) leaves the session pointing
                // at a closed window → "No window could be found" for every
                // subsequent command. Creating only the main window keeps the
                // session valid for the whole test suite. Backend init then
                // runs from the main window via useInit.initApp
                // (→ invoke('initialize')) instead of from the splash.
                // Exception (issue #977): a brand-new user under E2E_BACKGROUND
                // keeps the splash (e2e_keeps_splash) and the spec switches to
                // "main" itself.
                // Why focused=true: preserves the main-window-only E2E launch's
                // single creation-time activation — focused(false) is a known
                // click-swallow risk for the url-download specs (see show_main's
                // doc).
                window::create_main_window(app.handle(), window_theme, true)?;
                window::register_main_window_events(app.handle());
                // Keep the shown-but-unfocused webview fully live when it
                // gets covered or the machine idles (occlusion/inactivity
                // suspension + App Nap off) — see the fn doc for details.
                #[cfg(target_os = "macos")]
                if window::is_e2e_background() {
                    window::keep_webview_alive(app.handle());
                }
            } else {
                // Create the splash window first. The main window is created by
                // finish_splash once initialization completes, so the maximized
                // restore never races a splash-time geometry lock.
                window::create_splash_window(
                    app.handle(),
                    window_theme,
                    if first_run { None } else { language },
                    splash_preset,
                )?;
            }

            // Initialize logging plugin with app_data_dir/logs path
            let log_dir = app
                .path()
                .app_data_dir()
                .expect("Failed to get app_data_dir")
                .join("logs");
            std::fs::create_dir_all(&log_dir).expect("Failed to create logs directory");

            // Run TTL cleanup for old log files (30 days)
            if let Err(e) = crate::utils::log_cleanup::cleanup_old_logs(&log_dir, 30) {
                log::warn!("[BE] Failed to cleanup old logs: {}", e);
            }

            // Register log plugin dynamically with custom path
            // Stdout is disabled by default; uncomment if needed for debugging
            // Why: users attach app.log to issue reports and home-relative
            // paths embed the OS account name, so redaction is central in
            // the format hook — new log statements cannot reintroduce the
            // leak (issue #941).
            let home_dir = std::env::home_dir()
                .map(|p| p.to_string_lossy().into_owned())
                .unwrap_or_default();
            let log_plugin = tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .rotation_strategy(tauri_plugin_log::RotationStrategy::KeepSome(30))
                .max_file_size(10_000_000) // 10MB
                .timezone_strategy(tauri_plugin_log::TimezoneStrategy::UseLocal)
                .format(crate::utils::log_redact::home_redaction_formatter(home_dir))
                .targets([
                    // Mirror only WARN-and-above logs to stderr so the dev
                    // terminal surfaces warnings/errors without flooding it
                    // with INFO noise (stderr is unbuffered, so
                    // panics/crashes don't lose log lines). The global level
                    // stays Info, so the Folder target below still captures
                    // INFO. Stdout is left disabled.
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Stderr)
                        .filter(|metadata| metadata.level() <= log::Level::Warn),
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Folder {
                        path: log_dir,
                        file_name: Some("app".into()),
                    }),
                ])
                .build();
            app.handle()
                .plugin(log_plugin)
                .expect("Failed to register log plugin");

            // Log startup information
            let package_info = app.package_info();
            log::info!(
                "[BE] Application started - name: {}, version: {}, platform: {}",
                package_info.name,
                package_info.version,
                std::env::consts::OS
            );

            // Install the macOS app menu (About/Edit/Window). No-op on other
            // platforms; errors are logged but never fatal so the app still
            // boots even if the menu fails to register.
            #[cfg(target_os = "macos")]
            {
                if let Err(e) = menu::install_app_menu(app.handle()) {
                    log::error!("[BE] Failed to install macOS app menu: {}", e);
                }
                // The "About <App>" menu item (id "about"; see menu.rs)
                // opens the in-app About dialog rather than the native
                // sheet, so the user sees the same environment info as
                // Settings → About. Forward the click to the frontend via
                // the `menu:about` event.
                use tauri::Emitter;
                app.on_menu_event(|handle, event| match event.id().as_ref() {
                    "about" => {
                        let _ = handle.emit("menu:about", ());
                    }
                    "select_all" => {
                        let _ = handle.emit("menu:select-all", ());
                    }
                    _ => {}
                });
            }

            // Main window event handlers (close/resize/move → save geometry) and
            // devtools are registered in finish_splash after the main window is
            // created, since it doesn't exist at setup time (only the splash).

            // Initialize cookie cache
            app.manage(CookieCache::default());

            // Initialize shared HTTP client for parallel segment downloads
            // Why: a single reqwest::Client is shared across all downloads so
            //   keep-alive connection pooling works across parallel segments,
            //   instead of building (and tearing down) a new client per
            //   download as before (issue #491).
            // Connection pool is tuned in build_download_client() (fixed at max
            //   segment concurrency, see WHY docs there).
            let client = crate::utils::downloads::build_download_client();
            app.manage(Arc::new(client));
            log::info!("[BE] Shared HTTP client initialized");

            // Development mode: Initialize simulate logout flag
            #[cfg(debug_assertions)]
            {
                app.manage(SimulateLogoutFlag::default());
            }

            // Devtools (debug) now opens from register_main_window_events after
            // the main window is created.
            Ok(())
        });

    builder
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            // CAUTION: Cmd+Q (macOS native quit), programmatic exit(), and OS
            // shutdown all bypass WindowEvent::CloseRequested. Without this hook,
            // geometry is never saved on those exit paths and the window fails to
            // restore on next launch. ExitRequested fires while the main window
            // is still alive, so the current geometry can still be read.
            match event {
                tauri::RunEvent::ExitRequested { .. } => {
                    window::save_window_geometry(app_handle);
                    log::info!("[BE] Application exit requested - window geometry saved");
                }
                // macOS: the Dock icon was clicked while the main window is
                // hidden in the tray — bring it back.
                // Note: matching has_visible_windows=false only — a Dock click
                // with visible windows is plain activation that macOS handles
                // itself; there is nothing to restore.
                #[cfg(target_os = "macos")]
                tauri::RunEvent::Reopen {
                    has_visible_windows: false,
                    ..
                } => tray::show_main_window(app_handle),
                _ => {}
            }
        });
}

/// Validates whether ffmpeg is properly installed and functional.
///
/// This command checks if the ffmpeg binary exists at the expected location
/// and verifies that it can be executed successfully.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing application paths
///
/// # Returns
///
/// Returns `true` if ffmpeg is installed and functional, `false` otherwise.
#[tauri::command]
async fn validate_ffmpeg(app: AppHandle) -> bool {
    ffmpeg::validate_ffmpeg(&app).await
}

/// Downloads and installs the ffmpeg binary for the current platform.
///
/// This command downloads the appropriate ffmpeg binary for Windows or macOS,
/// extracts it to the application library directory, and sets proper permissions.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing application paths
///
/// # Returns
///
/// Returns `Ok(true)` on successful installation, `Ok(false)` if the platform
/// is not supported, or an error message if the download/installation fails.
///
/// # Errors
///
/// Returns an error if:
/// - The download fails
/// - Extraction fails
/// - Permission setting fails (macOS)
#[tauri::command]
async fn install_ffmpeg(app: AppHandle) -> Result<bool, String> {
    ffmpeg::install_ffmpeg(&app)
        .await
        .map_err(|e| e.to_string())
}

/// Retrieves Bilibili cookies from the local Firefox browser.
///
/// This command reads the Firefox cookies database, extracts Bilibili-related
/// cookies, and stores them in the application's memory cache for subsequent
/// API requests.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing the cookie cache
///
/// # Returns
///
/// Returns `Ok(loaded)` if Bilibili cookies were found and cached successfully,
/// `Ok(noCookies)` if no cookies were found, `Ok(accessDenied)` when the OS
/// refuses to read the Firefox data.
///
/// # Errors
///
/// Returns an error if:
/// - Firefox cookies database cannot be accessed
/// - Database read operation fails
#[tauri::command]
async fn get_cookie(app: AppHandle) -> Result<cookie::CookieOutcome, String> {
    cookie::get_cookie(&app).await.map_err(|e| e.to_string())
}

#[tauri::command]
fn open_macos_privacy_settings(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        use tauri_plugin_opener::OpenerExt;
        // Why: the per-app folder grant (kTCCServiceSystemPolicyAppData) that
        // blocks Firefox cookie reads is listed under System Settings >
        // Privacy & Security > Files and Folders; deep-linking straight to
        // that pane instead of the settings top page.
        app.opener()
            .open_url(
                "x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders",
                None::<&str>,
            )
            .map_err(|e| e.to_string())
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
        Err("unsupported platform".to_string())
    }
}

/// Fetches the logged-in user information from Bilibili.
///
/// This command retrieves the current user's profile information using
/// cached cookies. Returns a User object with `has_cookie` indicating
/// whether valid cookies are available.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing the cookie cache
///
/// # Returns
///
/// Returns a User object with user profile data if cookies are available,
/// or a User object with `has_cookie: false` if no cookies are found.
///
/// # Errors
///
/// Returns an error if:
/// - The API request fails (when cookies are available)
/// - Response parsing fails (when cookies are available)
#[tauri::command]
async fn fetch_user(app: AppHandle) -> Result<User, String> {
    bilibili::fetch_user_info(&app)
        .await
        .map_err(|e| e.to_string())
}

/// Retrieves comprehensive metadata for a Bilibili video.
///
/// This command fetches video information including title, parts, available
/// quality options, thumbnails, and duration for the specified video ID.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing the cookie cache
/// * `video_id` - Bilibili video ID (BV identifier)
///
/// # Returns
///
/// Returns the video metadata including all parts and quality options.
///
/// # Errors
///
/// Returns an error if:
/// - No valid cookies are available
/// - The API request fails
/// - Response parsing fails
/// - Video is not found or inaccessible
#[tauri::command]
async fn fetch_video_info(app: AppHandle, video_id: String) -> Result<Video, String> {
    bilibili::fetch_video_info(&app, &video_id)
        .await
        .map_err(|e| e.to_string())
}

/// Fetches available subtitles for a specific video part.
///
/// This command retrieves subtitle information from Bilibili's Player v2 API
/// for a single video part. Used for lazy-loading subtitles when the user
/// opens the subtitle accordion.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing the cookie cache
/// * `bvid` - Bilibili video ID (BV identifier)
/// * `cid` - Content ID for the specific video part
///
/// # Returns
///
/// Returns a list of available subtitles with language info and URLs.
/// Returns an empty list if no subtitles are available or on error.
#[tauri::command]
async fn fetch_subtitles_for_part(
    app: AppHandle,
    bvid: String,
    cid: i64,
) -> Result<Vec<SubtitleDto>, String> {
    bilibili::fetch_subtitles_for_part(&app, &bvid, cid)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn export_subtitle(
    app: AppHandle,
    output_dir: String,
    subtitle_url: String,
    file_name: String,
    max_duration_secs: Option<f64>,
) -> Result<String, String> {
    bilibili::export_subtitle(
        &app,
        &output_dir,
        &subtitle_url,
        &file_name,
        max_duration_secs,
    )
    .await
}

/// Fetches available video and audio qualities for a specific part.
///
/// Used for lazy-loading qualities when the part is rendered.
///
/// # Arguments
///
/// * `app` - Tauri application handle
/// * `bvid` - Bilibili video ID (BV identifier)
/// * `cid` - Content ID for the specific video part
///
/// # Returns
///
/// Returns a tuple of (video_qualities, audio_qualities, audio_absent).
/// `audio_absent` is true when the source video has no audio track at all
/// (issue #446) — distinct from durl format where audio is embedded.
#[tauri::command]
async fn fetch_part_qualities(
    app: AppHandle,
    bvid: String,
    cid: i64,
) -> Result<(Vec<Quality>, Vec<Quality>, bool), String> {
    bilibili::fetch_part_qualities(&app, &bvid, cid)
        .await
        .map_err(|e| e.to_string())
}

/// Downloads a Bilibili video with specified quality settings.
///
/// This command downloads the video and audio streams separately, then merges
/// them using ffmpeg. Progress updates are emitted to the frontend during
/// the download process.
///
/// # Arguments
///
/// * `app` - Tauri application handle
/// * `bvid` - Bilibili video ID (BV identifier)
/// * `cid` - Content ID for the specific video part
/// * `filename` - Desired output filename (extension is optional; .mp4 will be added if not present)
/// * `quality` - Video quality ID (e.g., 116 for 1080P60)
/// * `audio_quality` - Audio quality ID
/// * `download_id` - Unique identifier for tracking this download
/// * `parent_id` - Optional parent download ID for multi-part videos
///
/// # Returns
///
/// Returns the output file path on successful download and merge, or an error message.
///
/// # Errors
///
/// Returns an error if:
/// - Cookies are missing or invalid (`ERR::COOKIE_MISSING`)
/// - Selected quality is not available (`ERR::QUALITY_NOT_FOUND`)
/// - Disk space is insufficient (`ERR::DISK_FULL`)
/// - Download fails due to network issues (`ERR::NETWORK`)
/// - ffmpeg merge fails (`ERR::MERGE_FAILED`)
/// - Download is cancelled (`ERR::CANCELLED`)
#[tauri::command]
async fn download_video(
    app: AppHandle,
    options: bilibili::DownloadOptions,
) -> Result<String, String> {
    bilibili::download_video(&app, &options).await
}

/// Cancels a specific download by its ID.
///
/// This command signals the download to stop and cleans up any temporary files.
/// The download will receive an `ERR::CANCELLED` error and emit a
/// `download_cancelled` event to the frontend.
///
/// # Arguments
///
/// * `download_id` - Unique identifier of the download to cancel
///
/// # Returns
///
/// Returns `Ok(true)` if the download was found and cancelled,
/// `Ok(false)` if the download was not found (may have already completed
/// or already been cancelled by a previous call).
///
/// # Example
///
/// ```typescript
/// const wasCancelled = await invoke<boolean>('cancel_download', { downloadId: 'BV123-p1' });
/// ```
#[tauri::command]
async fn cancel_download(app: AppHandle, download_id: String) -> Result<bool, String> {
    use crate::handlers::concurrency::DOWNLOAD_CANCEL_REGISTRY;
    use tauri::Emitter;

    // Signal cancellation
    let was_found = DOWNLOAD_CANCEL_REGISTRY.cancel(&download_id);

    if was_found {
        // Emit cancellation event to frontend
        let _ = app.emit(
            "download_cancelled",
            serde_json::json!({ "downloadId": download_id }),
        );
    } else {
        // No token: a pre-enqueued pending child (download_video not started
        // yet), a finished download whose token was already removed, or a
        // running download already cancelled by a previous cancel_download
        // call (cancel() removes the token to stay idempotent). Mark it
        // pre-cancelled so download_video rejects it on start, mirroring
        // cancel_all_downloads. We deliberately do NOT emit
        // download_cancelled here: for an already-cancelled running download
        // the first cancel already emitted it (a duplicate would show a
        // second toast), and for a pending child the frontend's pending
        // reducer has already finalized the row to 'cancelled' — so an emit
        // here is redundant in every case.
        DOWNLOAD_CANCEL_REGISTRY.mark_cancelled(&download_id);
    }

    Ok(was_found)
}

/// Cancels all active downloads.
///
/// This command signals all in-progress downloads to stop and cleans up
/// their temporary files. Each cancelled download will emit a
/// `download_cancelled` event to the frontend.
///
/// # Returns
///
/// Returns the number of downloads that were cancelled.
///
/// # Example
///
/// ```typescript
/// const count = await invoke<number>('cancel_all_downloads');
/// ```
#[tauri::command]
async fn cancel_all_downloads(app: AppHandle, download_ids: Vec<String>) -> Result<usize, String> {
    use crate::handlers::concurrency::DOWNLOAD_CANCEL_REGISTRY;
    use tauri::Emitter;

    // Mark all requested IDs (including not-yet-started pending children) as
    // cancelled so download_video rejects them on start.
    DOWNLOAD_CANCEL_REGISTRY.mark_cancelled_many(&download_ids);

    // Force-cancel every registered token. Per-ID cancel() can miss an
    // in-flight download due to timing, so cancel_all() is more reliable for
    // stopping a running download. Serial-download assumption means there is
    // effectively one parent at a time, so the blast radius is bounded.
    let active_ids = DOWNLOAD_CANCEL_REGISTRY.get_all_ids();
    let count = DOWNLOAD_CANCEL_REGISTRY.cancel_all();

    // Emit cancellation events for each active download
    for download_id in active_ids {
        let _ = app.emit(
            "download_cancelled",
            serde_json::json!({ "downloadId": download_id }),
        );
    }

    Ok(count)
}

/// Retrieves the current application settings.
///
/// This command loads settings from the settings.json file. If the file doesn't
/// exist, it creates one with default values. Falls back to the system's default
/// download directory if no custom path is configured.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing application paths
///
/// # Returns
///
/// Returns the current application settings.
///
/// # Errors
///
/// Returns an error if:
/// - Settings file cannot be read
/// - JSON parsing fails
#[tauri::command]
async fn get_settings(app: AppHandle) -> Result<Settings, String> {
    settings::get_settings(&app)
        .await
        .map_err(|e| e.to_string())
}

/// Updates and persists the application settings.
///
/// This command validates and saves the provided settings to settings.json.
/// It verifies that the download output path exists and is a valid directory.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing application paths
/// * `settings` - New settings to be saved
///
/// # Returns
///
/// Returns `Ok(())` on successful save.
///
/// # Errors
///
/// Returns an error if:
/// - The patch is not a JSON object (`ERR:SETTINGS_PATCH_INVALID`)
/// - The merged settings fail type validation (`ERR:SETTINGS_PATCH_INVALID`)
/// - The patch changes `dlOutputPath` and the path is invalid
///   (`ERR:SETTINGS_PATH_NOT_SET` / `ERR:SETTINGS_PATH_NOT_EXIST` /
///   `ERR:SETTINGS_PATH_NOT_DIRECTORY`)
/// - File write fails
#[tauri::command]
async fn patch_settings(app: AppHandle, patch: serde_json::Value) -> Result<(), String> {
    settings::patch_settings(&app, patch).await
}

/// Updates the library storage path and moves ffmpeg to the new location.
///
/// This command:
/// 1. Gets the current lib_path from settings (defaults to app_data_dir()/lib/)
/// 2. Moves ffmpeg from the old path to the new path with validation
/// 3. Updates settings.json with the new lib_path
/// 4. Returns an error on failure (original lib_path is preserved)
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing paths and settings
/// * `new_path` - New library path (used as-is for user-specified paths)
///
/// # Returns
///
/// Returns `Ok(())` on successful move and settings update.
///
/// # Errors
///
/// Returns an error if:
/// - Source ffmpeg validation fails
/// - Directory creation fails
/// - Copy operation fails
/// - Validation fails (new path is cleaned up)
/// - Settings update fails
#[tauri::command]
async fn update_lib_path(app: AppHandle, new_path: String) -> Result<(), String> {
    use crate::utils::paths;

    // Use the user-selected path as-is (no /lib suffix for user-specified paths)
    let new_lib_path = PathBuf::from(&new_path);

    // Get old ffmpeg root path
    let old_ffmpeg_path = paths::get_ffmpeg_root_path(&app);

    // Determine new ffmpeg root path using the shared platform resolver
    let new_ffmpeg_path = new_lib_path.join(paths::ffmpeg_subdir());

    // Move ffmpeg (if it exists)
    if old_ffmpeg_path.exists() {
        ffmpeg::move_ffmpeg(old_ffmpeg_path.clone(), new_ffmpeg_path).await?;
    }

    // Update settings with the new lib_path only (field patch, issue #563):
    // a full-object save would overwrite settings another app instance
    // saved in the meantime.
    // Note: the key must be the literal serde name "libPath" (see
    // models/settings.rs). Patch keys bypass struct (de)serialization, so a
    // mistyped key goes unnoticed here: it is pruned as unknown on save and
    // the save has no effect.
    let patch = serde_json::json!({
        "libPath": new_lib_path.to_str().map(|s| s.to_string()),
    });
    settings::patch_settings(&app, patch).await?;

    Ok(())
}

/// Returns the current library path.
///
/// This command returns the currently configured lib_path.
/// If no custom path is set, returns the default path (app_data_dir()/lib/).
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing application paths
///
/// # Returns
///
/// Returns the current library path as a string.
#[tauri::command]
async fn get_current_lib_path(app: AppHandle) -> Result<String, String> {
    use crate::utils::paths;

    let lib_path = paths::get_lib_path(&app);
    lib_path
        .to_str()
        .map(|s| s.to_string())
        .ok_or_else(|| "Failed to convert lib path to string".to_string())
}

/// Aggregated application and environment information.
///
/// WHY: The About dialog renders this, and the future bug-report flow
/// (separate feature) reuses the same command to prefill GitHub issue
/// bodies — so the shape is intentionally flat and stable.
#[derive(serde::Serialize)]
struct AppInfo {
    app_name: String,
    app_version: String,
    tauri_version: String,
    os_name: String,
    os_version: String,
    arch: String,
}

/// Returns aggregated application and environment information.
///
/// `app_version` comes from `tauri.conf.json`'s `version` field (the same
/// value `@tauri-apps/api/app`'s `getVersion()` returns). `os_*` and
/// `arch` come from `tauri-plugin-os`.
#[tauri::command]
async fn get_app_info(app: AppHandle) -> AppInfo {
    let package_info = app.package_info();
    AppInfo {
        app_name: package_info.name.to_string(),
        app_version: package_info.version.to_string(),
        tauri_version: tauri::VERSION.to_string(),
        os_name: tauri_plugin_os::platform().to_string(),
        os_version: tauri_plugin_os::version().to_string(),
        arch: tauri_plugin_os::arch().to_string(),
    }
}

/// Retrieves all download history entries.
///
/// Returns all persisted history entries from the history store.
///
/// # Errors
///
/// Returns an error if the history store cannot be accessed.
#[tauri::command]
async fn get_history(app: AppHandle) -> Result<Vec<HistoryEntry>, String> {
    let store = HistoryStore::new(&app).map_err(|e| e.to_string())?;
    Ok(store.get_all())
}

/// Adds a new entry to download history.
///
/// Persists a history entry to the history store. The entry is inserted
/// at the beginning of the history (newest first).
///
/// # Errors
///
/// Returns an error if:
/// - The entry data is invalid
/// - The history store cannot be written to
#[tauri::command]
async fn add_history_entry(app: AppHandle, entry: HistoryEntry) -> Result<(), String> {
    let store = HistoryStore::new(&app).map_err(|e| e.to_string())?;
    store.add_entry(entry)
}

/// Removes a history entry by ID.
///
/// Deletes a single history entry from the history store.
///
/// # Errors
///
/// Returns an error if:
/// - The entry with the given ID is not found
/// - The history store cannot be written to
#[tauri::command]
async fn remove_history_entry(app: AppHandle, id: String) -> Result<(), String> {
    let store = HistoryStore::new(&app).map_err(|e| e.to_string())?;
    store.remove_entry(&id)
}

/// Clears all download history entries.
///
/// Removes all history entries from the history store.
///
/// # Errors
///
/// Returns an error if the history store cannot be written to.
#[tauri::command]
async fn clear_history(app: AppHandle) -> Result<(), String> {
    let store = HistoryStore::new(&app).map_err(|e| e.to_string())?;
    store.clear()
}

/// Searches history entries with query and filters.
///
/// Searches through history entries using an optional query string and filters.
///
/// # Errors
///
/// Returns an error if the history store cannot be accessed.
#[tauri::command]
async fn search_history(
    app: AppHandle,
    query: Option<String>,
    filters: Option<HistoryFilters>,
) -> Result<Vec<HistoryEntry>, String> {
    let store = HistoryStore::new(&app).map_err(|e| e.to_string())?;
    Ok(store.search(query, filters))
}

/// Escapes a string value for RFC 4180 compliant CSV output.
///
/// Quotes the value if it contains commas, quotes, or newlines.
/// Embedded quotes are escaped by doubling them.
fn escape_csv(s: &str) -> String {
    let needs_quoting = s.contains(['"', ',', '\n', '\r']);
    if needs_quoting {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s.to_string()
    }
}

/// Formats history entries as CSV (header row + one row per entry; `None`
/// fields become empty cells). Extracted from `export_history` so the
/// column layout is unit-testable without an AppHandle.
fn history_to_csv(entries: &[HistoryEntry]) -> String {
    let mut csv = String::from(
        "id,title,bvid,url,downloaded_at,status,file_size,quality,duration,thumbnail_url,version\n",
    );
    for entry in entries {
        csv.push_str(&format!(
            "{},{},{},{},{},{},{},{},{},{},{}\n",
            escape_csv(&entry.id),
            escape_csv(&entry.title),
            entry.bvid.as_deref().map(escape_csv).unwrap_or_default(),
            escape_csv(&entry.url),
            escape_csv(&entry.downloaded_at),
            escape_csv(&entry.status),
            entry.file_size.map(|s| s.to_string()).unwrap_or_default(),
            entry.quality.as_deref().map(escape_csv).unwrap_or_default(),
            entry.duration.map(|d| d.to_string()).unwrap_or_default(),
            entry
                .thumbnail_url
                .as_deref()
                .map(escape_csv)
                .unwrap_or_default(),
            escape_csv(&entry.version),
        ));
    }
    csv
}

/// Exports history entries in JSON or CSV format.
///
/// Serializes all history entries to the specified format.
///
/// # Arguments
///
/// * `app` - Tauri application handle
/// * `format` - Export format: "json" or "csv"
///
/// # Returns
///
/// Returns the serialized data as a string.
///
/// # Errors
///
/// Returns an error if:
/// - The format is invalid
/// - Serialization fails
#[tauri::command]
async fn export_history(app: AppHandle, format: String) -> Result<String, String> {
    let store = HistoryStore::new(&app).map_err(|e| e.to_string())?;
    let entries = store.get_all();

    match format.as_str() {
        "json" => serde_json::to_string_pretty(&entries).map_err(|e| e.to_string()),
        "csv" => Ok(history_to_csv(&entries)),
        _ => Err(format!("Invalid format: {}. Supported: json, csv", format)),
    }
}

/// Reveals a file in the system's file manager.
///
/// Opens the parent folder and selects the specified file.
/// Uses `tauri-plugin-opener` for cross-platform file manager
/// integration without spawning console windows.
///
/// # Arguments
///
/// * `app` - Tauri application handle
/// * `path` - Absolute path to the file to reveal
///
/// # Returns
///
/// Returns `Ok(())` on success, or an error message if the operation fails.
///
/// # Errors
///
/// Returns an error if:
/// - The file does not exist
/// - The file manager cannot be opened
#[tauri::command]
async fn reveal_in_folder(app: AppHandle, path: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .reveal_item_in_dir(&path)
        .map_err(|e| format!("Failed to reveal file: {}", e))
}

/// Reveals the current log file (`app.log`) in the system file manager.
///
/// Builds the log path from the app data directory using the same scheme
/// as the log plugin setup, then asks the OS file manager to open the
/// logs folder with `app.log` selected. The frontend never assembles
/// backend-owned paths.
///
/// # Arguments
///
/// * `app` - Tauri application handle
///
/// # Errors
///
/// Returns an error if:
/// - The app data directory cannot be resolved
/// - The file manager cannot be opened
#[tauri::command]
async fn reveal_log_file(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let log_file = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?
        // Note: "app.log" must stay in sync with the log plugin in run()'s
        // setup() (log_dir join("logs") + file_name: Some("app".into())); the
        // plugin appends the ".log" suffix, so grepping "app.log" will not find
        // that site. Drift only fails at runtime when the user clicks the button.
        .join("logs")
        .join("app.log");
    app.opener()
        .reveal_item_in_dir(&log_file)
        .map_err(|e| format!("Failed to reveal log file: {}", e))
}

/// Opens a file with the system's default application.
///
/// Uses `tauri-plugin-opener` to open files without spawning
/// console windows on Windows.
///
/// # Arguments
///
/// * `app` - Tauri application handle
/// * `path` - Absolute path to the file to open
///
/// # Returns
///
/// Returns `Ok(())` on success, or an error message if the operation fails.
///
/// # Errors
///
/// Returns an error if:
/// - The file does not exist
/// - No application is associated with the file type
#[tauri::command]
async fn open_file(app: AppHandle, path: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_path(&path, None::<&str>)
        .map_err(|e| format!("Failed to open file: {}", e))
}

/// Holds the `update.lock` file (and its flock) once this process starts an
/// update session (issue #560).
///
/// The lock is intentionally never released while the process lives: an
/// install ends in a relaunch anyway, and the OS frees the flock on process
/// death, so a crashed session never blocks the next one.
static UPDATE_SESSION_LOCK: std::sync::Mutex<Option<std::fs::File>> = std::sync::Mutex::new(None);

/// Claims the exclusive right to run an update download for this machine.
///
/// Called by the frontend at the moment the user actually starts the update
/// (not on the availability check). Fails with `ERR::UPDATE_IN_PROGRESS` when
/// another app instance already holds the session — that instance finishes
/// the install and this one picks the new version up on its next check.
#[tauri::command]
async fn begin_update_session(app: AppHandle) -> Result<(), String> {
    let mut guard = UPDATE_SESSION_LOCK
        .lock()
        .map_err(|_| "ERR::UPDATE_LOCK_POISONED".to_string())?;
    if guard.is_some() {
        // This process already holds the session (e.g. user pressed retry).
        return Ok(());
    }

    let lock_path = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?
        .join("update.lock");
    let file = updater::try_acquire_update_lock(&lock_path)?;

    *guard = Some(file);
    log::info!("[BE] begin_update_session: acquired update.lock");
    Ok(())
}

/// Fetches all release notes from GitHub for versions newer than current.
///
/// This command retrieves all releases from the GitHub repository,
/// filters them to include only versions newer than the current version,
/// and merges their release notes into a single Markdown document.
///
/// # Arguments
///
/// * `owner` - Repository owner (e.g., "j4rviscmd")
/// * `repo` - Repository name (e.g., "bilibili-downloader-gui")
/// * `current_version` - Current application version (e.g., "1.1.0")
///
/// # Returns
///
/// Returns merged release notes for all newer versions as a Markdown-formatted string.
///
/// # Errors
///
/// Returns an error if:
/// - The GitHub API request fails (network issues, rate limit, etc.)
/// - The current version cannot be parsed as semver
///
/// # Example
///
/// Why: private #[tauri::command] making a live GitHub API call; doctests compile as a
/// separate crate and can neither import private items nor hit the network (rust-test job)
/// ```ignore
/// let notes = get_release_notes("j4rviscmd", "bilibili-downloader-gui", "1.1.0").await?;
/// // notes contains Markdown formatted release notes for all newer versions
/// ```
#[tauri::command]
async fn get_release_notes(
    owner: String,
    repo: String,
    current_version: String,
) -> Result<String, String> {
    updater::fetch_all_release_notes(&owner, &repo, &current_version)
        .await
        .map_err(|e| e.to_string())
}

/// Fetches all published releases as a Markdown document.
///
/// Unlike `get_release_notes`, this returns all releases regardless
/// of version, sorted newest-first.
///
/// # Arguments
///
/// * `owner` - Repository owner (e.g., "j4rviscmd")
/// * `repo` - Repository name (e.g., "bilibili-downloader-gui")
///
/// # Returns
///
/// Returns all release notes as a Markdown-formatted string.
///
/// # Errors
///
/// Returns an error if the GitHub API request fails.
#[tauri::command]
async fn get_all_release_notes(owner: String, repo: String) -> Result<String, String> {
    updater::fetch_all_releases_markdown(&owner, &repo)
        .await
        .map_err(|e| e.to_string())
}

/// Fetches the star count for a GitHub repository.
///
/// This command retrieves the current stargazers count for the specified
/// repository via the GitHub API. No authentication is required for public
/// repositories.
///
/// # Arguments
///
/// * `owner` - Repository owner (e.g., "j4rviscmd")
/// * `repo` - Repository name (e.g., "bilibili-downloader-gui")
///
/// # Returns
///
/// Returns the star count as a number.
///
/// # Errors
///
/// Returns an error if:
/// - The GitHub API request fails (network issues, rate limit exceeded)
/// - The repository is not found or private
/// - Invalid owner/repo parameters
///
/// # Example
///
/// Why: private #[tauri::command] making a live GitHub API call; doctests compile as a
/// separate crate and can neither import private items nor hit the network (rust-test job)
/// ```ignore
/// let stars = get_repo_stars("j4rviscmd", "bilibili-downloader-gui".to_string()).await?;
/// println!("Stars: {}", stars);
/// ```
#[tauri::command]
async fn get_repo_stars(owner: String, repo: String) -> Result<usize, String> {
    github::fetch_repo_stars(&owner, &repo)
        .await
        .map_err(|e| e.to_string())
}

/// Fetches all favorite folders for the logged-in user.
///
/// # Arguments
///
/// * `app` - Tauri application handle
/// * `mid` - User's member ID
///
/// # Returns
///
/// List of favorite folders with metadata.
///
/// # Errors
///
/// Returns an error if:
/// - Cookies are unavailable (`ERR::COOKIE_MISSING`)
/// - API request fails
#[tauri::command]
async fn fetch_favorite_folders(app: AppHandle, mid: i64) -> Result<Vec<FavoriteFolder>, String> {
    favorites::fetch_favorite_folders(&app, mid)
        .await
        .map_err(|e| e.to_string())
}

/// Fetches videos from a specific favorite folder with pagination.
///
/// # Arguments
///
/// * `app` - Tauri application handle
/// * `media_id` - Favorite folder ID
/// * `page_num` - Page number (1-indexed)
/// * `page_size` - Number of items per page (max 20)
///
/// # Returns
///
/// Paginated list of videos with metadata.
///
/// # Errors
///
/// Returns an error if:
/// - Cookies are unavailable (`ERR::COOKIE_MISSING`)
/// - API request fails
#[tauri::command]
async fn fetch_favorite_videos(
    app: AppHandle,
    media_id: i64,
    page_num: i32,
    page_size: i32,
) -> Result<FavoriteVideoListResponse, String> {
    favorites::fetch_favorite_videos(&app, media_id, page_num, page_size)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn fetch_video_favorite_folders(
    app: AppHandle,
    mid: i64,
    rid: i64,
) -> Result<Vec<FavoriteFolder>, String> {
    favorites::fetch_video_favorite_folders(&app, mid, rid)
        .await
        .map_err(|e| e.to_string())
}

/// Lists the avids of every favorited video of the logged-in user.
///
/// # Arguments
///
/// * `app` - Tauri application handle
/// * `mid` - User's member ID
///
/// # Returns
///
/// Avids across all favorite folders.
///
/// # Errors
///
/// Returns an error if cookies are unavailable (`ERR::COOKIE_MISSING`)
/// or an API request fails.
#[tauri::command]
async fn fetch_favorited_video_ids(app: AppHandle, mid: i64) -> Result<Vec<i64>, String> {
    favorites::fetch_favorited_video_ids(&app, mid)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn deal_favorite(
    app: AppHandle,
    rid: i64,
    add_media_ids: Vec<i64>,
    del_media_ids: Vec<i64>,
) -> Result<(), String> {
    favorites::deal_favorite(&app, rid, add_media_ids, del_media_ids)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn remove_favorite_videos(
    app: AppHandle,
    media_id: i64,
    resources: Vec<i64>,
) -> Result<(), String> {
    favorites::remove_favorite_videos(&app, media_id, resources)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn fetch_playlist(app: AppHandle, playlist: PlaylistRef) -> Result<Playlist, String> {
    playlists::fetch_playlist(&app, playlist)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn fetch_space_page(app: AppHandle, mid: i64, pn: i32) -> Result<SpacePage, String> {
    playlists::fetch_space_page(&app, mid, pn)
        .await
        .map_err(|e| e.to_string())
}

/// Fetches watch history from Bilibili with pagination support.
///
/// This command retrieves the user's viewing history from Bilibili.
/// Requires valid Bilibili cookies for authentication.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing cookie cache
/// * `max` - Maximum number of entries to fetch (0 for default, typically 20)
/// * `view_at` - Timestamp cursor for pagination (0 for first page)
///
/// # Returns
///
/// Returns a `WatchHistoryResponse` containing:
/// - `entries`: List of watch history entries with video metadata
/// - `cursor`: Pagination cursor for fetching more entries
///
/// # Errors
///
/// Returns an error if:
/// - Cookies are unavailable (`ERR::COOKIE_MISSING`)
/// - User is not logged in (`ERR::UNAUTHORIZED`)
/// - HTTP request fails
/// - Response parsing fails
#[tauri::command]
async fn fetch_watch_history(
    app: AppHandle,
    max: i64,
    view_at: i64,
) -> Result<bilibili::WatchHistoryResponse, String> {
    bilibili::fetch_watch_history(&app, max, view_at).await
}

/// Searches bilibili videos by keyword.
///
/// Wraps the `search_type=video` WBI-signed endpoint; returns up to 20
/// entries per page. Works logged out (buvid3 device cookie only).
/// `filters` carries the optional video-search filters (sort order /
/// duration bucket / zone id); invalid values normalize to the bilibili
/// defaults inside the handler.
///
/// # Errors
///
/// Returns an error if the keyword is empty (`ERR::SEARCH_KEYWORD_EMPTY`),
/// the request is rate-limited/blocked (`ERR::RATE_LIMITED`), the HTTP
/// request fails, or the response cannot be parsed.
#[tauri::command]
async fn search_videos(
    app: AppHandle,
    keyword: String,
    page: i64,
    filters: Option<SearchFilters>,
) -> Result<bilibili::SearchResponse, String> {
    bilibili::search_videos(&app, &keyword, page, filters).await
}

/// Fetches keyword suggestions for a partial search input.
///
/// Wraps the open `main/suggest` endpoint; returns up to 10 keywords.
/// Best-effort: transport/API failures degrade to an empty list; a malformed
/// 200 body returns Err (absorbed by the frontend's catch).
#[tauri::command]
async fn search_suggest(app: AppHandle, keyword: String) -> Result<Vec<String>, String> {
    bilibili::search_suggest(&app, &keyword).await
}

/// Fetches the popular (综合热门) video feed — the video-search page's
/// default entry view before the first keyword search.
///
/// Works logged out; logged-in users get a personalized ranking (the
/// cached Cookie header rides the shared BiliApi transport).
///
/// # Errors
///
/// Returns an error if the request is rate-limited/blocked
/// (`ERR::RATE_LIMITED`), the HTTP request fails, or the response cannot
/// be parsed.
#[tauri::command]
async fn fetch_popular_videos(
    app: AppHandle,
    page: i64,
) -> Result<bilibili::SearchResponse, String> {
    bilibili::fetch_popular_videos(&app, page).await
}

/// Fetches the personalized web-home recommendation feed (empty when
/// logged out or on failure — a decorative shelf above the popular feed).
#[tauri::command]
async fn fetch_home_recommendations(
    app: AppHandle,
) -> Result<Vec<bilibili::SearchResultEntry>, String> {
    bilibili::fetch_home_recommendations(&app).await
}

/// Fetches the local search-keyword history (newest first, up to 10).
#[tauri::command]
async fn get_search_history(app: AppHandle) -> Result<Vec<SearchHistoryEntry>, String> {
    let store = SearchHistoryStore::new(&app).map_err(|e| e.to_string())?;
    Ok(store.get_all())
}

/// Records a submitted search keyword into the local search history.
///
/// Blank keywords are a no-op; failures are non-critical but surfaced (the
/// frontend fire-and-forgets with a catch).
#[tauri::command]
async fn record_search(app: AppHandle, keyword: String) -> Result<(), String> {
    let keyword = keyword.trim().to_string();
    if keyword.is_empty() {
        return Ok(());
    }
    let store = SearchHistoryStore::new(&app).map_err(|e| e.to_string())?;
    // Why: pins the same compact RFC 3339 shape as the download-history
    // store's timestamps (handlers/history_session.rs `now_rfc3339`), so
    // both persisted JSON stores share one timestamp convention.
    let now = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
    store.record(&keyword, &now)
}

/// Removes one keyword from the search history and returns the updated list,
/// so the frontend refreshes its panel state in a single round trip.
#[tauri::command]
async fn remove_search_history_entry(
    app: AppHandle,
    keyword: String,
) -> Result<Vec<SearchHistoryEntry>, String> {
    let store = SearchHistoryStore::new(&app).map_err(|e| e.to_string())?;
    store.remove(&keyword)?;
    Ok(store.get_all())
}

/// Clears the entire search history.
#[tauri::command]
async fn clear_search_history(app: AppHandle) -> Result<(), String> {
    let store = SearchHistoryStore::new(&app).map_err(|e| e.to_string())?;
    store.clear()
}

/// Fetches the bilibili hot-search (trending) keyword list (up to 10).
///
/// Wraps the WBI-signed `search/square` endpoint; best-effort like
/// `search_suggest` — failures degrade to an empty list.
#[tauri::command]
async fn search_trending(app: AppHandle) -> Result<Vec<bilibili::TrendingKeyword>, String> {
    bilibili::search_trending(&app).await
}

/// Cleans up orphaned temporary files from interrupted downloads.
///
/// Scans the lib directory for temp files matching:
/// - `temp_video_*.m4s`
/// - `temp_audio_*.m4s`
/// - `temp_sub_*.srt`
///
/// Files older than 24 hours are deleted. Errors during the scan or
/// individual deletions are logged, and the counts are returned via
/// `CleanupResult`.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing lib path
///
/// # Returns
///
/// Returns a `CleanupResult` containing:
/// - `deleted_count`: Number of files successfully deleted
/// - `failed_count`: Number of files that failed to delete
#[tauri::command]
async fn cleanup_temp_files(app: AppHandle) -> Result<cleanup::CleanupResult, String> {
    Ok(cleanup::cleanup_temp_files(&app, None))
}

/// Trims a local MP4 file by start/end time using ffmpeg stream copy.
///
/// Returns the absolute path of the written output file.
#[tauri::command]
async fn trim_video(
    app: AppHandle,
    options: trim::TrimOptions,
) -> Result<trim::TrimResult, String> {
    trim::trim_video(&app, &options).await
}

/// Rotates a local MP4 file by 90°, 180°, or 270°.
///
/// Returns the absolute path of the written output file.
#[tauri::command]
async fn rotate_video(
    app: AppHandle,
    options: rotation::RotationOptions,
) -> Result<rotation::RotationResult, String> {
    rotation::rotate_video(&app, &options).await
}

#[tauri::command]
async fn concat_videos(
    app: AppHandle,
    options: concat::ConcatOptions,
) -> Result<concat::ConcatResult, String> {
    concat::concat_videos(&app, &options).await
}

/// Extracts the audio track from a local MP4 file into MP3 or M4a.
///
/// Returns the absolute path of the written output file.
#[tauri::command]
async fn extract_audio(
    app: AppHandle,
    options: audio::AudioOptions,
) -> Result<audio::AudioResult, String> {
    audio::extract_audio(&app, &options).await
}

/// Probes the audio stream bitrate (kbps) of a local media file.
///
/// Returns `null` when ffmpeg reports no concrete bitrate (e.g. VBR). Used
/// by the frontend to disable lossy up-conversion presets and to auto-select
/// the best-effort bitrate.
#[tauri::command]
async fn probe_audio_bitrate(app: AppHandle, input_path: String) -> Result<Option<u32>, String> {
    let ffmpeg_path = crate::utils::paths::get_ffmpeg_path(&app);
    Ok(crate::utils::ffmpeg_probe::probe_audio_bitrate_kbps(&ffmpeg_path, &input_path).await)
}

/// Downscale video resolution using ffmpeg scale filter.
///
/// Returns the absolute path of the written output file.
#[tauri::command]
async fn extract_resolution(
    app: AppHandle,
    options: resolution::ResolutionOptions,
) -> Result<resolution::ResolutionResult, String> {
    resolution::extract_resolution(&app, &options).await
}

/// Probes the video stream resolution (width × height) of a local media file.
///
/// Returns the video dimensions in pixels. Used by the frontend to display
/// the current resolution and validate target height selection.
#[tauri::command]
async fn probe_video_resolution(
    app: AppHandle,
    input_path: String,
) -> Result<Option<crate::utils::ffmpeg_probe::VideoResolution>, String> {
    let ffmpeg_path = crate::utils::paths::get_ffmpeg_path(&app);
    Ok(crate::utils::ffmpeg_probe::probe_video_resolution(&ffmpeg_path, &input_path).await)
}

/// Generates a GIF or WebM animation from a time range of a local MP4 file.
///
/// Returns the absolute path of the written output file.
#[tauri::command]
async fn generate_animation(
    app: AppHandle,
    options: gif::GifOptions,
) -> Result<gif::GifResult, String> {
    gif::generate_animation(&app, &options).await
}

/// Extracts a single frame of a local MP4 as JPEG bytes.
#[tauri::command]
async fn extract_video_frame(
    app: AppHandle,
    input_path: String,
    time_sec: f64,
) -> Result<tauri::ipc::Response, String> {
    delogo::extract_video_frame(&app, &input_path, time_sec).await
}

/// Probes the duration in seconds of a local media file.
#[tauri::command]
async fn probe_video_duration(app: AppHandle, input_path: String) -> Result<Option<f64>, String> {
    let ffmpeg_path = crate::utils::paths::get_ffmpeg_path(&app);
    Ok(crate::utils::ffmpeg_probe::probe_duration_sec(&ffmpeg_path, &input_path).await)
}

/// Removes fixed-position logos from a local MP4 by re-encoding with ffmpeg.
#[tauri::command]
async fn remove_logo(
    app: AppHandle,
    options: delogo::DelogoOptions,
) -> Result<delogo::DelogoResult, String> {
    delogo::remove_logo(&app, &options).await
}

/// Sets the simulate logout flag for development mode.
///
/// When enabled, all API requests will behave as if the user is not logged in,
/// regardless of whether valid cookies are present. This allows testing
/// non-logged-in user behavior without actually clearing cookies.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing the flag state
/// * `enabled` - Whether to enable or disable the simulate logout flag
///
/// # Returns
///
/// Returns `Ok(())` on success.
///
/// # Errors
///
/// Returns an error if the flag state cannot be accessed.
///
/// # Note
///
/// This command is only available in debug builds. Calling it in release
/// builds will result in a "command not found" error.
#[cfg(debug_assertions)]
#[tauri::command]
async fn set_simulate_logout(app: AppHandle, enabled: bool) -> Result<(), String> {
    if let Some(flag) = app.try_state::<SimulateLogoutFlag>() {
        if let Ok(mut guard) = flag.enabled.lock() {
            *guard = enabled;
            return Ok(());
        }
    }
    Err("Failed to access simulate logout state".to_string())
}

// ============================================================================
// Bangumi Commands
// ============================================================================

/// Retrieves comprehensive metadata for a Bilibili bangumi episode.
///
/// This command fetches bangumi information including title, episodes,
/// and available quality options.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing the cookie cache
/// * `ep_id` - Bangumi episode ID (e.g., 3051843)
///
/// # Returns
///
/// Returns the bangumi metadata including all episodes and quality options.
///
/// # Errors
///
/// Returns an error if:
/// - Episode is not found (`ERR::BANGUMI_NOT_FOUND`)
/// - Episode is VIP-only (`ERR::BANGUMI_VIP_ONLY`)
/// - Region restricted (`ERR::BANGUMI_REGION_RESTRICTED`)
/// - API request fails
#[tauri::command]
async fn fetch_bangumi_info(app: AppHandle, ep_id: i64) -> Result<Video, String> {
    bilibili::fetch_bangumi_info(&app, ep_id)
        .await
        .map_err(|e| e.to_string())
}

/// Fetches available video and audio qualities for a bangumi episode part.
///
/// Used for lazy-loading qualities when the part is rendered.
///
/// # Arguments
///
/// * `app` - Tauri application handle
/// * `ep_id` - Bangumi episode ID
/// * `cid` - Content ID for the specific video part
///
/// # Returns
///
/// Returns a tuple of (video_qualities, audio_qualities, is_preview).
#[tauri::command]
async fn fetch_bangumi_part_qualities(
    app: AppHandle,
    ep_id: i64,
    cid: i64,
) -> Result<(Vec<Quality>, Vec<Quality>, Option<bool>), String> {
    bilibili::fetch_bangumi_part_qualities(&app, ep_id, cid)
        .await
        .map_err(|e| e.to_string())
}

/// Expands a b23.tv short URL to its full bilibili.com URL.
///
/// This command follows HTTP redirects to resolve the final URL.
/// Used to convert short URLs like `https://b23.tv/BV1xx411c7XD` to
/// full URLs like `https://www.bilibili.com/video/BV1xx411c7XD`.
///
/// # Arguments
///
/// * `url` - The b23.tv short URL to expand
///
/// # Returns
///
/// Returns the final URL after following all redirects.
///
/// # Errors
///
/// Returns an error string starting with `ERR::SHORT_URL_EXPAND` if:
/// - The HTTP request fails
/// - The redirect limit (5) is exceeded
/// - Network issues occur
///
/// # Example
///
/// ```typescript
/// const fullUrl = await invoke<string>('expand_short_url', {
///   url: 'https://b23.tv/BV1xx411c7XD'
/// });
/// // fullUrl: 'https://www.bilibili.com/video/BV1xx411c7XD'
/// ```
#[tauri::command]
async fn expand_short_url(url: String) -> Result<String, String> {
    bilibili::expand_short_url(url).await
}

// ============================================================================
// QR Code Login Commands
// ============================================================================

/// Generates a QR code for Bilibili login.
///
/// Returns a base64-encoded PNG image and a polling key.
/// The QR code is valid for 180 seconds.
///
/// # Returns
///
/// Returns `QrCodeResult` with:
/// - `qrCodeImage`: Base64 data URL of the QR code image
/// - `qrcodeKey`: Key for polling the login status
///
/// # Errors
///
/// Returns an error if:
/// - The API request fails
/// - QR code generation fails
#[tauri::command]
async fn generate_qr_code(app: AppHandle) -> Result<QrCodeResult, String> {
    qr_login::generate_qr_code(&app).await
}

/// Polls the QR code login status.
///
/// Call this repeatedly (e.g., every 2 seconds) after generating a QR code.
/// The QR code expires after 180 seconds.
///
/// # Arguments
///
/// * `qrcode_key` - The key from `generate_qr_code`
///
/// # Returns
///
/// Returns `QrPollResult` with:
/// - `status`: Current status (waitingForScan, scannedWaitingConfirm, success, expired, error)
/// - `message`: Status message for display
/// - `session`: Session data (only on success, but stored internally)
///
/// # Status Codes
///
/// - `waitingForScan`: User hasn't scanned yet
/// - `scannedWaitingConfirm`: User scanned but didn't confirm on mobile
/// - `success`: Login successful, session stored
/// - `expired`: QR code expired, generate a new one
/// - `error`: Unknown error occurred
#[tauri::command]
async fn poll_qr_status(app: AppHandle, qrcode_key: String) -> Result<QrPollResult, String> {
    qr_login::poll_qr_status(&app, &qrcode_key).await
}

/// Logs out by clearing the stored QR session and cookies.
///
/// After calling this, the user will need to log in again.
///
/// # Returns
///
/// Returns `Ok(())` on success.
#[tauri::command]
async fn qr_logout(app: AppHandle) -> Result<(), String> {
    qr_login::logout(&app).await
}

/// Applies manually pasted cookie text and logs in when it verifies.
///
/// # Arguments
///
/// * `text` - Raw Cookie header string (`SESSDATA=...; bili_jct=...`) or a
///   JSON object of cookie name/value pairs
///
/// # Returns
///
/// Returns `Ok(())` when the cookie was parsed, verified via the nav API,
/// and committed to the encrypted session storage.
///
/// # Errors
///
/// Returns `ERR::MANUAL_COOKIE_FORMAT_INVALID`,
/// `ERR::MANUAL_COOKIE_MISSING_SESSDATA`, `ERR::MANUAL_COOKIE_INVALID`, or
/// a raw network error string.
#[tauri::command]
async fn apply_manual_cookie(app: AppHandle, text: String) -> Result<(), String> {
    handlers::manual_login::apply_manual_cookie(&app, &text).await
}

/// Sets the preferred login method.
///
/// # Arguments
///
/// * `method` - Login method: "firefox", "qrCode", or "manual"
///
/// # Returns
///
/// Returns `Ok(())` on success.
#[tauri::command]
async fn set_login_method(app: AppHandle, method: String) -> Result<(), String> {
    let login_method = match method.to_lowercase().as_str() {
        "firefox" => LoginMethod::Firefox,
        "qrcode" => LoginMethod::QrCode,
        "manual" => LoginMethod::Manual,
        _ => return Err(format!("Invalid login method: {}", method)),
    };
    qr_login::set_login_method(&app, login_method).await
}

/// Gets the current login method preference.
///
/// # Returns
///
/// Returns the login method: "firefox", "qrCode", or "manual".
#[tauri::command]
async fn get_login_method(app: AppHandle) -> Result<String, String> {
    let method = qr_login::get_login_method(&app).await?;
    Ok(match method {
        LoginMethod::Firefox => "firefox".to_string(),
        LoginMethod::QrCode => "qrCode".to_string(),
        LoginMethod::Manual => "manual".to_string(),
    })
}

/// Gets the current login state.
///
/// # Returns
///
/// Returns the full login state including method and session info.
///
/// NOTE: multi-process freshness (issue #560) — this always reads the latest
/// login_state.json, but the UI snapshots it once at startup. A login or
/// logout performed in another app instance is therefore not reflected in
/// this window until restart. Accepted as a known limitation (low impact:
/// simultaneous login flows in two windows are unrealistic); revisit if that
/// changes.
#[tauri::command]
async fn get_login_state(app: AppHandle) -> Result<LoginState, String> {
    qr_login::get_login_state(&app).await
}

/// Loads stored QR session on app startup.
///
/// This should be called during app initialization if QR login is preferred.
///
/// # Returns
///
/// Returns `true` if a QR session was restored, `false` otherwise.
#[tauri::command]
async fn load_qr_session(app: AppHandle) -> Result<bool, String> {
    qr_login::load_stored_session(&app).await
}

/// Checks if cookie refresh is needed.
///
/// Calls Bilibili's cookie info API to determine if the current session
/// needs to be refreshed.
///
/// # Returns
///
/// Returns `CookieRefreshInfo` with `refresh` flag indicating if refresh is needed.
#[tauri::command]
async fn check_cookie_refresh(app: AppHandle) -> Result<CookieRefreshInfo, String> {
    qr_login::check_cookie_refresh(&app).await
}

/// Refreshes the cookie using the stored refresh_token.
///
/// This function:
/// 1. Checks if refresh is needed
/// 2. Generates CorrespondPath
/// 3. Fetches refresh_csrf
/// 4. Calls cookie refresh API
/// 5. Confirms the refresh
/// 6. Updates stored session with new cookies and refresh_token
///
/// # Returns
///
/// Returns the new session data on success.
#[tauri::command]
async fn refresh_cookie(app: AppHandle) -> Result<Session, String> {
    qr_login::refresh_cookie(&app).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn history_csv_rows_include_duration_column() {
        let entry = HistoryEntry {
            id: "a-1".into(),
            title: "t".into(),
            bvid: None,
            url: "u".into(),
            downloaded_at: "2026-10-13T00:00:00Z".into(),
            status: "completed".into(),
            error_message: None,
            file_size: None,
            quality: None,
            duration: None,
            thumbnail_url: None,
            version: "1.0".into(),
        };

        // Header pins the column order (duration sits between quality and
        // thumbnail_url).
        assert_eq!(
            history_to_csv(&[]),
            "id,title,bvid,url,downloaded_at,status,file_size,quality,duration,thumbnail_url,version\n"
        );

        // Legacy entry (no duration) renders an empty cell.
        assert_eq!(
            history_to_csv(std::slice::from_ref(&entry)),
            "id,title,bvid,url,downloaded_at,status,file_size,quality,duration,thumbnail_url,version\n\
             a-1,t,,u,2026-10-13T00:00:00Z,completed,,,,,1.0\n"
        );

        // New entries carry the duration in seconds.
        let with_duration = HistoryEntry {
            duration: Some(287),
            ..entry
        };
        assert_eq!(
            history_to_csv(&[with_duration]),
            "id,title,bvid,url,downloaded_at,status,file_size,quality,duration,thumbnail_url,version\n\
             a-1,t,,u,2026-10-13T00:00:00Z,completed,,,287,,1.0\n"
        );
    }
}
