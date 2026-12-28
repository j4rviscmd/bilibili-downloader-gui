//! Window creation and geometry persistence.
//!
//! Two-window model (Discord-style splash):
//! - "splash": borderless, fixed-size, centered splash window shown on launch
//!   while initialization runs behind it. The whole window is draggable via
//!   `data-tauri-drag-region` on the frontend.
//! - "main": the application window, created after the splash finishes, with
//!   saved geometry / maximized restore.
//!
//! Why no splash-time geometry lock: the previous design locked the main
//! window with resizable(false)+maximizable(false) during the splash and
//! restored maximized via builder.maximized(true). On Windows, a maximized
//! window is only clamped to the work area (excluding the taskbar) while
//! WS_THICKFRAME (resizable) is present, so the locked+maximized restore
//! covered the taskbar until enable_window_resize flipped resizable back on.
//! Splitting the splash into its own window removes that conflict entirely —
//! the main window is built resizable and maximizes correctly from the start.

use std::path::Path;

use crate::models::settings::{Settings, UiTheme};
use crate::utils::locked_json;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Theme, WebviewUrl, WebviewWindowBuilder};
// Local E2E background mode: raw SW_SHOWNOACTIVATE show in reveal_without_focus
// (same 0.62 crate copy tauri itself compiles).
#[cfg(target_os = "windows")]
use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_HIDE, SW_SHOWNOACTIVATE};

const WINDOW_STATE_FILE: &str = "window-state.json";
const DEFAULT_WIDTH: f64 = 980.0;
// Why: the expanded sidebar outgrew 609 (41.75rem + 3px = 629.25px at a
// 15px root font; issue #979). 640 is near the ceiling too: Full HD at 150%
// scaling on Windows 11 leaves ~641px of inner height (672px work area,
// 30px title bar, 1px border), so larger root fonts scroll the nav.
const DEFAULT_HEIGHT: f64 = 640.0;
const MIN_WIDTH: f64 = 980.0;
const MIN_HEIGHT: f64 = 640.0;
const WINDOW_TITLE: &str = "Bilibili Downloader";
const GEOMETRY_STORE_KEY: &str = "windowGeometry";

/// Composes the native window title: fixed app name + version (issue #598).
///
/// The version is always included so it is visible from the first frame,
/// before the frontend runs. Update availability is NOT reflected here —
/// the frontend shows the AppBar "update available" button instead
/// (issue #599). Debug builds (`tauri dev`) carry a "(dev) " prefix so a dev
/// window stays distinguishable from a release window; once a page mounts,
/// the frontend `usePageTitle` hook re-applies the same prefix.
fn window_title(version: &str) -> String {
    compose_window_title(version, cfg!(debug_assertions))
}

/// Pure split of [`window_title`] (test seam, issue #646): title composition
/// over an explicit dev flag so both variants are testable regardless of the
/// profile the test binary itself runs under.
fn compose_window_title(version: &str, dev: bool) -> String {
    let prefix = if dev { "(dev) " } else { "" };
    format!("{prefix}{WINDOW_TITLE} v{version}")
}

// Splash window dimensions (logical). Square on all platforms for a consistent
// Discord-style splash. Tunable; the frontend splash route fills this area.
// Note: The splash typography in src/features/splash/ui/SplashScreen.tsx is
// hand-tuned to these dimensions; resize it alongside any change here.
const SPLASH_WIDTH: f64 = 360.0;
const SPLASH_HEIGHT: f64 = 360.0;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WindowGeometry {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    // CONSTRAINT: `#[serde(default)]` keeps deserialization backward-compatible
    // with store entries written before this field existed (older versions only
    // persisted x/y/width/height).
    #[serde(default)]
    maximized: bool,
}

impl WindowGeometry {
    /// Fallback used when `read_raw_geometry` returns None.
    const DEFAULT: Self = Self {
        x: 0.0,
        y: 0.0,
        width: DEFAULT_WIDTH,
        height: DEFAULT_HEIGHT,
        maximized: false,
    };
}

/// Builds the splash route URL with the language/theme/preset query params.
///
/// - No saved language (first run): `splashscreen?setup=1` for the language
///   selection screen.
/// - Otherwise: `splashscreen?lang={lang}` plus `&theme=dark` when the saved
///   theme is dark, so the splash renders light/dark from the first frame
///   (the frontend treats a missing param as light).
/// - `&preset={preset}` for any non-default theme preset, mirroring the
///   theme convention: the frontend defaults to bilibili when the param
///   is absent.
fn splash_url(language: Option<&str>, theme: Option<Theme>, preset: Option<&str>) -> String {
    let Some(lang) = language else {
        return "splashscreen?setup=1".to_string();
    };
    let mut url = format!("splashscreen?lang={lang}");
    if matches!(theme, Some(Theme::Dark)) {
        url.push_str("&theme=dark");
    }
    if let Some(preset) = preset.filter(|p| *p != "bilibili") {
        url.push_str("&preset=");
        url.push_str(preset);
    }
    url
}

/// Creates the borderless, fixed-size, centered splash window.
///
/// Content is served from the frontend "/splashscreen" route. `decorations
/// (false)` removes the title bar/borders; the frontend makes the whole
/// window draggable via `data-tauri-drag-region`. Resizable/maximizable are
/// disabled because the splash has a fixed size.
///
/// `transparent(true)` makes the OS window background transparent so the
/// frontend can render rounded corners (via CSS `border-radius`): without it
/// the area outside the rounded corners would be filled by the opaque window
/// background and the rounded shape wouldn't be visible. On macOS the default
/// `shadow(true)` keeps the native drop shadow, which follows the rounded
/// outline. Windows opts out of that shadow (`shadow(false)` below): there it
/// comes from the DWM window frame, whose opaque white backing shows through
/// the transparent corners as white wedges.
// Why coverage(off): OS window creation via WebviewWindowBuilder; needs a real event loop and display — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub fn create_splash_window(
    app: &AppHandle,
    theme: Option<Theme>,
    language: Option<String>,
    preset: Option<&str>,
) -> Result<(), Box<dyn std::error::Error>> {
    let url = splash_url(language.as_deref(), theme, preset);
    let builder = WebviewWindowBuilder::new(app, "splash", WebviewUrl::App(url.into()))
        .title(window_title(&app.package_info().version.to_string()))
        .theme(theme.or(Some(Theme::Light)))
        .inner_size(SPLASH_WIDTH, SPLASH_HEIGHT)
        .min_inner_size(SPLASH_WIDTH, SPLASH_HEIGHT)
        .max_inner_size(SPLASH_WIDTH, SPLASH_HEIGHT)
        .decorations(false)
        .transparent(true)
        .center()
        .resizable(false)
        // Why visible(false): the webview needs a frame to load the splash
        // route before first paint. The frontend invokes show_splash once
        // React has mounted, so the user never sees the blank/black loading
        // frame.
        .visible(false)
        // Why: wry activates a window at creation time on Windows
        // (MoveFocus); in E2E background mode even that single activation
        // must not happen for the splash (issue #977).
        .focused(!is_e2e_background());
    #[cfg(target_os = "windows")]
    let builder = builder.shadow(false);
    builder.build()?;
    Ok(())
}

/// Shows the splash window after the frontend has mounted. Called via
/// `show_splash` from SplashScreen's first effect to avoid a black frame
/// while the webview loads the splash route.
#[tauri::command]
// Why coverage(off): directly drives the OS window (show/focus); no headless equivalent — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub fn show_splash(app: AppHandle) -> Result<(), String> {
    if let Some(splash) = app.get_webview_window("splash") {
        // Why: show() + set_focus() below activates the splash — background
        // mode must reveal it without activation, same as show_main
        // (issue #977).
        if is_e2e_background() {
            return reveal_without_focus(&splash);
        }
        splash.show().map_err(|e| format!("{e}"))?;
        splash.set_focus().map_err(|e| format!("{e}"))?;
    }
    Ok(())
}

/// Checks the `E2E_BACKGROUND` environment variable. Only wdio.local.conf.ts
/// (local-real E2E) sets it; CI fixture E2E (wdio.conf.ts) and normal runs
/// never do — mirrors `qr_login::is_e2e_testing`'s shape so the
/// background-window behavior is scoped to local E2E runs alone.
pub(crate) fn is_e2e_background() -> bool {
    std::env::var("E2E_BACKGROUND")
        .map(|v| v == "true")
        .unwrap_or(false)
}

pub(crate) fn e2e_keeps_splash(first_run: bool) -> bool {
    keeps_splash_in_e2e(is_e2e_background(), first_run)
}

// Why: keep the splash only for a brand-new user under the local harness —
// the language-setup UI lives solely in the splash webview, but keying on
// E2E_TESTING alone would boot every CI fixture spec (they run without
// settings.json) from the splash and break them (issue #977).
fn keeps_splash_in_e2e(background: bool, first_run: bool) -> bool {
    background && first_run
}

#[cfg_attr(coverage, coverage(off))]
fn reveal_without_focus(window: &tauri::WebviewWindow) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        // Why raw ShowWindow and not show(): tao's set_visible
        // resolves to ShowWindow(SW_SHOW) on Windows — the
        // MARKER_DONT_FOCUS escape hatch only covers the
        // creation-time show — which ACTIVATES the window and
        // steals keyboard focus on every call. SW_SHOWNOACTIVATE
        // displays the window (still required: a hidden webview
        // gets throttled) in its saved/maximized placement without
        // activating it. Bypassing tao's VISIBLE flag is safe for
        // visibility reads: tao's is_visible() reads IsWindowVisible
        // live. It is NOT safe for hide(): tao's set_visible only acts
        // on a flag diff, so hide-to-tray re-checks and calls hide_raw.
        let hwnd = window.hwnd().map_err(|e| format!("{e}"))?;
        unsafe {
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        }
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        // Show without focusing: on macOS the Accessory policy (see
        // setup) means the app can never become active, so plain show()
        // cannot take keyboard/menu-bar focus from the foreground app.
        window.show().map_err(|e| format!("{e}"))
    }
}

#[cfg(target_os = "windows")]
#[cfg_attr(coverage, coverage(off))]
pub(crate) fn hide_raw(window: &tauri::Window) {
    if let Ok(hwnd) = window.hwnd() {
        unsafe {
            let _ = ShowWindow(hwnd, SW_HIDE);
        }
    }
}

/// Shows the main window after its frontend has mounted. Called via
/// `show_main` from App's first effect — the window is created hidden by
/// `create_main_window`, so without this call it never appears.
///
/// In local E2E background mode (`E2E_BACKGROUND`) the window is shown but
/// NEVER re-focused after boot: on macOS the Accessory activation policy
/// (see setup) keeps the keyboard/menu bar with the developer's foreground
/// app; on Windows the show below uses raw SW_SHOWNOACTIVATE so the reveal
/// itself never steals focus (in the main-window-only E2E launch the
/// window is activated exactly once, at app start, by wry's creation-time
/// MoveFocus — see the E2E branch below for why full no-activation is not
/// viable on Windows).
/// Why show at all:
/// a never-shown window is never drawn, and WebKit suspends/throttles it
/// in ways the private-API tweaks cannot fully disable — measured
/// 2026-10-21 on an idle machine, hidden-window runs stalled mid-session
/// (download-dock button never became clickable, 0 downloads across the
/// whole suite). A visible window keeps the render loop, hit-testing and
/// DOM timers fully live. Covering it with other windows is fine:
/// `keep_webview_alive` disables occlusion-driven suspension.
#[tauri::command]
// Why coverage(off): directly drives the OS window (show/focus); no headless equivalent — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub fn show_main(app: AppHandle) -> Result<(), String> {
    if is_e2e_background() {
        if let Some(main) = app.get_webview_window("main") {
            // Why the window is allowed to stay activatable (and is in fact
            // activated ONCE at boot by wry's creation-time MoveFocus)
            // instead of full no-activation: an inactive WebView2 window
            // changes its commit cadence enough that the part-options
            // accordion's re-mount race absorbs every WebDriver click —
            // measured 2026-10-22, 4 url-download specs fail
            // deterministically with either focused(false) or
            // WS_EX_NOACTIVATE. macOS avoids this trade-off because the
            // Accessory policy + occlusion tweaks keep WKWebView JS fully
            // live; WebView2 has no equivalent. So on Windows the E2E
            // window takes focus exactly once, at app start.
            reveal_without_focus(&main)?;
        }
        log::info!("[BE] show_main: shown without focus (E2E_BACKGROUND)");
        return Ok(());
    }
    if let Some(main) = app.get_webview_window("main") {
        main.show().map_err(|e| format!("{e}"))?;
        main.set_focus().map_err(|e| format!("{e}"))?;
    }
    Ok(())
}

// Why Once: reached from several lifecycle points (E2E setup, finish_splash,
// first hide-to-tray), but the tweaks are process-global and their NSActivity
// token is deliberately leaked below — re-applying would stack never-released
// activities.
#[cfg(target_os = "macos")]
static KEEP_ALIVE_ONCE: std::sync::Once = std::sync::Once::new();

// Why coverage(off): only forwards to apply_keep_alive_tweaks, the same OS webview glue (issue #646 policy 4).
#[cfg(target_os = "macos")]
#[cfg_attr(coverage, coverage(off))]
pub(crate) fn keep_webview_alive(app: &AppHandle) {
    KEEP_ALIVE_ONCE.call_once(|| apply_keep_alive_tweaks(app));
}

/// Keeps the main webview's JavaScript fully live while its window is
/// hidden to the tray, or — under `E2E_BACKGROUND` — unfocused, covered by
/// other windows, or left on an idle machine (macOS only — Windows keeps
/// the window activated once at boot instead; see show_main's E2E branch
/// for why).
///
/// WKWebView suspends/throttles JS when the view is inactive or its window
/// is occluded — an unfocused E2E window already froze react-toastify
/// auto-close once (see the workaround in default-subtitle-mode.local.e2e.ts).
/// Three knobs, each covering a different suspension mechanism:
/// - `inactiveSchedulingPolicy = .none` (public, macOS 14+): no suspension
///   while the app is inactive
/// - `_setWindowOcclusionDetectionEnabled:NO` (private, availability-guarded):
///   covered windows no longer count as occluded
/// - an NSProcessInfo activity assertion: disables App Nap for the app and
///   its WebContent XPC children on an idle machine
// Why coverage(off): drives the OS webview via objc msg_send — no headless equivalent (issue #646 policy 4).
#[cfg(target_os = "macos")]
#[cfg_attr(coverage, coverage(off))]
fn apply_keep_alive_tweaks(app: &AppHandle) {
    // App Nap opt-out, process level: a hidden no-user-interaction app is
    // napped on an idle machine and its WebContent XPC children suspend JS
    // entirely — the WebKit tweaks below only cover view-level suspension.
    // Observed 2026-10-21: local E2E on an idle machine stalled all IPC
    // callbacks for 5.6 minutes until something poked the process; the
    // earlier "passing" runs only passed because parallel cargo/npm test
    // jobs kept the CPU busy. The activity assertion propagates to the
    // XPC children; UserInitiatedAllowingIdleSystemSleep leaves system
    // sleep policy untouched. Leaked on purpose: dropping the Retained
    // would end the activity and re-enable napping mid-run.
    {
        use objc2_foundation::{NSActivityOptions, NSProcessInfo, NSString};
        // Safe call in the resolved objc2-foundation 0.3.1 (beginActivity
        // is not unsafe there); no preconditions beyond the live receiver.
        let activity = NSProcessInfo::processInfo().beginActivityWithOptions_reason(
            NSActivityOptions::UserInitiatedAllowingIdleSystemSleep,
            &NSString::from_str("webview-keep-alive"),
        );
        std::mem::forget(activity);
    }
    let Some(webview) = app.get_webview("main") else {
        return;
    };
    // Why eprintln, not log::info: with_webview runs the closure
    // synchronously when already on the main thread (setup's case), which
    // is BEFORE the log plugin initializes — the line would be lost. The
    // app's stderr is piped through tauri-webdriver into the wdio console,
    // so local E2E output still shows it.
    let _ = webview.with_webview(|pw| {
        use objc2::runtime::NSObjectProtocol;

        let raw = pw.inner();
        if raw.is_null() {
            return;
        }
        // Safety: with_webview runs on the main thread and inner() is the
        // WKWebView backing this webview for as long as it exists (same
        // pattern as preview_embed's cookie injection).
        let wk: &objc2_web_kit::WKWebView = unsafe { &*(raw as *const _) };
        unsafe {
            let prefs = wk.configuration().preferences();
            // macOS 14+ only; older systems don't respond to the setter.
            if prefs.respondsToSelector(objc2::sel!(setInactiveSchedulingPolicy:)) {
                prefs.setInactiveSchedulingPolicy(objc2_web_kit::WKInactiveSchedulingPolicy::None);
            }
            // Private WebKit API; the guard means a future removal only
            // re-enables occlusion suspension instead of crashing.
            if wk.respondsToSelector(objc2::sel!(_setWindowOcclusionDetectionEnabled:)) {
                let _: () = objc2::msg_send![
                    wk,
                    _setWindowOcclusionDetectionEnabled: false
                ];
            }
        }
        eprintln!("[BE] webview keep-alive tweaks applied");
    });
}

/// Creates the main application window with saved or default geometry.
///
/// Built resizable (no splash-time lock) so the OS-native maximize clamps to
/// the work area on Windows. Call this from `finish_splash` after the splash
/// window is done. `focused`: whether wry activates the window at creation.
// Why coverage(off): OS window creation with platform-specific maximize branches — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub fn create_main_window(
    app: &AppHandle,
    theme: Option<Theme>,
    focused: bool,
) -> Result<(), Box<dyn std::error::Error>> {
    let geometry = read_saved_geometry(app);
    let should_maximize = geometry.as_ref().map(|g| g.maximized).unwrap_or(false);

    let mut builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
        .title(window_title(&app.package_info().version.to_string()))
        .theme(theme.or(Some(Theme::Light)))
        .min_inner_size(MIN_WIDTH, MIN_HEIGHT)
        // Why visible(false): until the webview's first paint the window
        // shows WebView2's default white background, which flashed between
        // the splash closing and the app UI appearing. The frontend reveals
        // the window via `show_main` once React has mounted (same pattern as
        // the splash window's `show_splash`).
        .visible(false)
        .focused(focused);

    // Maximized restoration branches by platform because the correct approach
    // differs between Windows and macOS.
    //
    // - Windows: builder.maximized(true) produces the OS-native maximized
    //   window, which correctly handles the invisible resize border (~7
    //   physical px). Sizing to the work area instead cannot reproduce that
    //   border and yields a window that spills over the taskbar or is smaller
    //   than a true maximize.
    //
    // - macOS: CAUTION — do NOT use builder.maximized(true). tao implements
    //   maximized by creating the window at inner_size, showing it, then
    //   calling set_maximized async — which dispatches
    //   setFrame:display:animate:YES (or NSWindow zoom:). Both branches
    //   animate and cannot be suppressed through Tauri's public API, so the
    //   "normal-size -> maximized" resize is always visible, even with
    //   visible(false)+show() (show() flushes the pending animated frame
    //   change). So on macOS we instead size the window to the primary
    //   monitor's work area at construction time. No post-create resize ever
    //   happens, so there is no animation. Trade-off: this yields a
    //   "maximized-sized normal window" rather than a true isZoomed state, so
    //   un-maximizing does not restore the previous size automatically.
    if should_maximize {
        #[cfg(target_os = "windows")]
        {
            // Why: set the saved (pre-maximize normal) geometry as inner_size
            // so un-maximizing auto-restores the previous size. Build
            // invisible and maximized so the normal-size frame never flashes
            // on screen; the reveal is deferred to `show_main`.
            if let Some(geo) = &geometry {
                builder = builder
                    .inner_size(geo.width, geo.height)
                    .position(geo.x, geo.y);
            }
            builder = builder.maximized(true);
        }
        #[cfg(not(target_os = "windows"))]
        {
            builder = match primary_monitor_work_area_logical(app) {
                Some((w, h, x, y)) => builder.inner_size(w, h).position(x, y),
                None => builder.inner_size(DEFAULT_WIDTH, DEFAULT_HEIGHT),
            };
        }
    } else {
        builder = match geometry {
            Some(geo) => builder
                .inner_size(geo.width, geo.height)
                .position(geo.x, geo.y),
            None => builder.inner_size(DEFAULT_WIDTH, DEFAULT_HEIGHT),
        };
    }

    builder.build()?;

    // No show()/set_focus() here: the window stays hidden until the frontend
    // has painted and invoked `show_main` (see show_main above). On Windows,
    // that show() also flushes the pending maximized frame built above.
    Ok(())
}

/// Closes the splash window and creates the main window with restored geometry.
///
/// Called from the frontend after initialization completes. The main window is
/// built resizable so the OS-native maximize clamps to the work area (no
/// taskbar occlusion during restore).
#[tauri::command]
// Why coverage(off): orchestrates real window close/create on the event loop — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub async fn finish_splash(app: AppHandle) -> Result<(), String> {
    log::info!("[BE] finish_splash: called");
    let theme = read_window_theme(&app);
    // Why async: WebviewWindowBuilder::build() must run on the main thread's
    // event loop. A synchronous command occupies the main thread and deadlocks
    // the window creation. An async command runs on a worker thread, freeing
    // the main thread so build() can proceed.
    // Why: the only E2E path reaching finish_splash is the splash-keeping
    // first run (issue #977) — its main window must not take focus; the
    // main-window-only E2E launch never comes through here (setup creates
    // the main window directly with focused=true).
    // Note: if clicks get swallowed on this route (known focused(false)
    // risk, see show_main's doc), the sanctioned fallback is focused=true
    // here — accepting one activation at the handoff (issue #977 design).
    create_main_window(&app, theme, !is_e2e_background()).map_err(|e| {
        log::error!("[BE] finish_splash: create_main_window error: {e}");
        format!("{e}")
    })?;
    log::info!("[BE] finish_splash: main window created");
    register_main_window_events(&app);

    // Why: this route bypasses setup's E2E branch, where these tweaks run
    // right after main-window creation (lib.rs); gated on E2E_BACKGROUND
    // here, so normal launches are untouched (issue #977).
    #[cfg(target_os = "macos")]
    if is_e2e_background() {
        keep_webview_alive(&app);
    }
    // Close the splash AFTER the main window is up. Closing it first can leave
    // zero windows momentarily and trigger process exit before main is shown.
    if let Some(splash) = app.get_webview_window("splash") {
        let _ = splash.close();
    }
    log::info!("[BE] finish_splash: done");
    Ok(())
}

/// Registers close/resize/move handlers (and opens devtools in debug) on the
/// main window. Must run AFTER the main window is created. In normal mode this
/// is called from `finish_splash` (after the splash creates the main window);
/// in the main-window-only E2E launch it is called directly from `setup`
/// because the splash window is skipped.
// Why coverage(off): registers OS event-loop handlers on a live window — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub(crate) fn register_main_window_events(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let app_handle = app.clone();
    window.on_window_event(move |event| match event {
        tauri::WindowEvent::CloseRequested { api, .. } => {
            save_window_geometry(&app_handle);
            if crate::tray::handle_close_requested(&app_handle, api) {
                log::info!("[BE] Main window hidden to tray");
            } else {
                log::info!("[BE] Application exiting - main window closed");
            }
        }
        // CAUTION: Cmd+Q (macOS) and programmatic exit() bypass CloseRequested,
        // so persisting here keeps the latest normal geometry available even
        // when the app exits without closing the window normally.
        // save_window_geometry internally skips fullscreen, minimized and
        // maximized-only states, so only real changes to the normal
        // geometry land on disk.
        tauri::WindowEvent::Resized { .. } | tauri::WindowEvent::Moved { .. } => {
            save_window_geometry(&app_handle);
        }
        _ => {}
    });

    crate::tray::sync_visibility(app, crate::tray::read_close_to_tray(app));

    // Devtools in debug builds (respects openDevtoolsOnStartup, skipped during
    // E2E tests). Moved here from setup because the main window no longer
    // exists at setup time.
    #[cfg(debug_assertions)]
    {
        if !crate::handlers::qr_login::is_e2e_testing() {
            let settings_path = crate::utils::paths::get_settings_path(app);
            let should_open = if settings_path.exists() {
                std::fs::read_to_string(&settings_path)
                    .ok()
                    .and_then(|content| serde_json::from_str::<Settings>(&content).ok())
                    .and_then(|s| s.open_devtools_on_startup)
                    .unwrap_or(true)
            } else {
                true
            };
            if should_open {
                // Why get_webview and not get_webview_window: sibling
                // webviews on main (the preview-player overlay, kept after
                // the first preview) make get_webview_window return None —
                // see preview_embed.rs inject_session_cookies.
                if let Some(win) = app.get_webview("main") {
                    win.open_devtools();
                }
            }
        }
    }
}

/// Reads the saved UI theme (if any) to apply to windows. Shared by lib::setup
/// (splash) and finish_splash (main) so both windows match the user theme.
pub fn read_window_theme(app: &AppHandle) -> Option<Theme> {
    read_window_theme_at(&crate::utils::paths::get_settings_path(app))
}

/// Path-injected split of [`read_window_theme`] (test seam, issue #646): the
/// settings-file read/parse against an explicit path so tests run against a
/// tempdir instead of the real-home settings store.
fn read_window_theme_at(settings_path: &Path) -> Option<Theme> {
    settings_path
        .exists()
        .then(|| {
            std::fs::read_to_string(settings_path)
                .ok()
                .and_then(|content| serde_json::from_str::<Settings>(&content).ok())
                .and_then(|s| s.theme)
        })
        .flatten()
        .map(|t| match t {
            UiTheme::Dark => Theme::Dark,
            UiTheme::Light => Theme::Light,
        })
}

/// Saves the current window geometry to the store.
///
/// Called from multiple lifecycle points (window close, app exit request,
/// resize, move) so geometry survives every exit path — including Cmd+Q on
/// macOS, which bypasses `WindowEvent::CloseRequested`.
///
/// Behavior:
/// - Fullscreen windows are skipped: the window reports full-screen bounds
///   here, and since the fullscreen state itself is intentionally not
///   persisted, overwriting would restore an oversized normal window.
/// - Minimized windows are skipped: on Windows a minimized window reports
///   the sentinel position (-32000,-32000 physical px) and a 0x0 client
///   size; persisting that corrupts the store, after which every restore
///   fails validation and silently falls back to defaults. Keeping the last
///   good save preserves both geometry and the maximized flag.
/// - Maximized windows persist only the `maximized` flag, reusing the last
///   saved normal geometry so un-maximizing on next launch restores the real
///   size instead of the full-screen bounds.
/// - Normal windows persist their current bounds with `maximized: false`.
// Why coverage(off): reads the live window state and writes the real app-data store — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub fn save_window_geometry(app: &AppHandle) {
    // Why get_window and not get_webview_window: sibling webviews on main
    // (the preview-player overlay, kept after the first preview) make
    // get_webview_window return None, which silently skipped every save
    // for the rest of the session — see preview_embed.rs
    // inject_session_cookies.
    let Some(window) = app.get_window("main") else {
        return;
    };

    // Skip while fullscreen: the reported bounds would corrupt the saved normal
    // geometry (fullscreen state itself is intentionally not persisted).
    let Ok(is_fullscreen) = window.is_fullscreen() else {
        return;
    };
    if is_fullscreen {
        return;
    }
    // Skip while minimized (see doc comment): the OS reports sentinel values
    // that would corrupt the persisted geometry.
    let Ok(is_minimized) = window.is_minimized() else {
        return;
    };
    if is_minimized {
        return;
    }

    let Ok(is_maximized) = window.is_maximized() else {
        return;
    };
    let Ok(scale) = window.scale_factor() else {
        return;
    };
    let Ok(size) = window.inner_size() else {
        return;
    };
    let logical_w = size.width as f64 / scale;
    let logical_h = size.height as f64 / scale;

    // Why: maximize() can dispatch its Resized event before is_maximized()
    // flips to true. Without the size check, a maximized window would be
    // persisted with work-area-sized bounds as the "normal" geometry,
    // corrupting the real normal size (so the next launch restores an
    // oversized normal window). Treat any window covering the work area as
    // maximized regardless of is_maximized() to prevent that.
    let effective_maximized = is_maximized || is_maximize_sized(app, logical_w, logical_h);

    // NOTE: Known trade-off of "Approach A" (maximized → work-area-sized
    // normal window at launch): the construction-time sizing emits a Resized
    // event, which can overwrite the user's real normal geometry with the
    // transient work-area bounds if they resize before the next persist.
    // This data loss is accepted as the cost of avoiding the startup flash.
    let geo = if effective_maximized {
        // Persist only the flag; reuse the last normal geometry so un-maximizing
        // on next launch restores the real size instead of full-screen bounds.
        let prev = prev_geometry_or_default(read_raw_geometry(app));
        WindowGeometry {
            maximized: true,
            ..prev
        }
    } else {
        let Ok(pos) = window.outer_position() else {
            return;
        };
        WindowGeometry {
            x: pos.x as f64 / scale,
            y: pos.y as f64 / scale,
            width: logical_w,
            height: logical_h,
            maximized: false,
        }
    };

    let Ok(dir) = app.path().app_data_dir() else {
        return;
    };
    let path = dir.join(WINDOW_STATE_FILE);
    // Why locked write: geometry saves fire on every Resized/Moved, so two
    // app instances can race; the lock + atomic rename (issue #560) keeps
    // the file well-formed. The write is synchronous and immediate — no
    // debounced autosave that Windows process teardown could swallow.
    if let Err(e) = locked_json::with_json_mut(&path, |value| {
        value[GEOMETRY_STORE_KEY] = serde_json::to_value(&geo).unwrap_or_default();
        Ok(())
    }) {
        log::warn!("[BE] save_window_geometry: failed to persist: {}", e);
    }
}

/// Fallback for the maximized-only save: the last saved normal geometry,
/// or defaults when the persisted entry is missing or implausible
/// (sub-minimum bounds, e.g. a minimized-window sentinel snapshot written
/// by versions without the minimized guard). Stops corrupted entries from
/// propagating indefinitely under `maximized: true`.
fn prev_geometry_or_default(raw: Option<WindowGeometry>) -> WindowGeometry {
    raw.filter(|g| g.width >= MIN_WIDTH && g.height >= MIN_HEIGHT)
        .unwrap_or(WindowGeometry::DEFAULT)
}

/// Returns the primary monitor's work area in logical coordinates as
/// (width, height, x, y).
///
/// Used by the macOS/Linux pseudo-maximize restore in create_main_window and
/// by the maximize-size self-heal in read_saved_geometry.
// Why coverage(off): queries the OS monitor configuration — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
fn primary_monitor_work_area_logical(app: &AppHandle) -> Option<(f64, f64, f64, f64)> {
    let monitor = app.primary_monitor().ok().flatten()?;
    let scale = monitor.scale_factor();
    let rect = monitor.work_area();
    Some((
        rect.size.width as f64 / scale,
        rect.size.height as f64 / scale,
        rect.position.x as f64 / scale,
        rect.position.y as f64 / scale,
    ))
}

/// Reads the raw persisted geometry value from the window-state store,
/// if present.
// Why coverage(off): reads window-state.json from the real app-data dir (mock_app resolves the real home) — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
fn read_geometry_value(app: &AppHandle) -> Option<serde_json::Value> {
    let path = app.path().app_data_dir().ok()?.join(WINDOW_STATE_FILE);
    locked_json::with_json(&path, |value| Ok(value.get(GEOMETRY_STORE_KEY).cloned()))
        .ok()
        .flatten()
}

/// Reads the raw saved geometry without monitor validation.
///
/// Unlike `read_saved_geometry`, this performs no position/size validation and
/// is used only to preserve the last normal geometry when persisting the
/// `maximized` flag alone (maximized windows report full-screen bounds).
// Why coverage(off): reads window-state.json from the real app-data dir (mock_app resolves the real home) — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
fn read_raw_geometry(app: &AppHandle) -> Option<WindowGeometry> {
    serde_json::from_value(read_geometry_value(app)?).ok()
}

/// Reads saved window geometry from the persistent store.
///
/// Returns `Some(geometry)` only when:
/// 1. A valid store entry exists
/// 2. Both dimensions meet the minimum size requirements
/// 3. The saved position falls within an active monitor
/// 4. At least one monitor can accommodate the saved size
///
/// Returns `None` otherwise, causing the caller to fall back to defaults.
// Why coverage(off): reads window-state.json from the real app-data dir; its validation logic is covered via validate_geometry tests — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
fn read_saved_geometry(app: &AppHandle) -> Option<WindowGeometry> {
    let geo: WindowGeometry = serde_json::from_value(read_geometry_value(app)?).ok()?;
    validate_geometry(
        geo,
        &monitor_rects(app),
        primary_monitor_work_area_logical(app),
    )
}

/// Pure decision core of [`read_saved_geometry`] over an explicit monitor
/// set: min-size clamp, the maximized+work-area-sized self-heal, and the
/// on-screen/fit validation. Split out so the rules are testable without
/// a live window manager (mock_app has no monitors).
fn validate_geometry(
    mut geo: WindowGeometry,
    monitors: &[MonitorRect],
    primary_work_area: Option<(f64, f64, f64, f64)>,
) -> Option<WindowGeometry> {
    geo.width = geo.width.max(MIN_WIDTH);
    geo.height = geo.height.max(MIN_HEIGHT);

    // Self-heal: older versions could persist work-area-sized bounds alongside
    // maximized: true (maximize()'s Resized raced ahead of is_maximized()).
    // Restoring that as a normal window would cover the taskbar / sit off-
    // screen during the splash. Since the window is re-maximized on launch
    // anyway, fall back to a centered default normal geometry as the
    // un-maximize restore target.
    if geo.maximized
        && monitors
            .iter()
            .any(|m| m.maximize_sized(geo.width, geo.height))
    {
        geo.width = DEFAULT_WIDTH;
        geo.height = DEFAULT_HEIGHT;
        if let Some((mw, mh, _, _)) = primary_work_area {
            geo.x = ((mw - DEFAULT_WIDTH) / 2.0).max(0.0);
            geo.y = ((mh - DEFAULT_HEIGHT) / 2.0).max(0.0);
        } else {
            geo.x = 0.0;
            geo.y = 0.0;
        }
    }

    let on_screen = monitors.iter().any(|m| m.contains_point(geo.x, geo.y));
    let fits = monitors.iter().any(|m| m.fits(geo.width, geo.height));
    if on_screen && fits {
        Some(geo)
    } else {
        None
    }
}

/// Returns the list of currently connected monitors.
///
/// Silently returns an empty list if the monitor query fails,
/// which causes position/size validation checks to fail safely.
// Why coverage(off): queries the OS monitor configuration — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
fn available_monitors(app: &AppHandle) -> Vec<tauri::Monitor> {
    app.available_monitors().unwrap_or_default()
}

/// A monitor's geometry in logical coordinates plus its work-area size.
///
/// Extracted from the AppHandle-coupled checks so the geometry math is
/// unit-testable without a running window manager.
#[derive(Debug, Clone, Copy)]
struct MonitorRect {
    /// Monitor origin in logical coordinates
    x: f64,
    y: f64,
    /// Full monitor size in logical coordinates
    w: f64,
    h: f64,
    /// Work-area (menu-bar/taskbar excluded) size in logical coordinates
    work_w: f64,
    work_h: f64,
    /// Monitor scale factor, for physical->logical conversions
    /// (see [`MonitorRect::contains_point`]).
    scale: f64,
}

impl MonitorRect {
    /// Physical-px tolerance for window-manager borders; converted to
    /// logical per monitor scale (see [`MonitorRect::contains_point`]).
    const OFFSCREEN_MARGIN_PHYSICAL_PX: f64 = 16.0;

    fn from_tauri(m: &tauri::Monitor) -> Self {
        let scale = m.scale_factor();
        let pos = m.position();
        let size = m.size();
        let work = m.work_area();
        Self {
            scale,
            x: pos.x as f64 / scale,
            y: pos.y as f64 / scale,
            w: size.width as f64 / scale,
            h: size.height as f64 / scale,
            work_w: work.size.width as f64 / scale,
            work_h: work.size.height as f64 / scale,
        }
    }

    /// True when the given logical dimensions are at least as large as this
    /// monitor's work area — i.e. the size corresponds to a maximized window,
    /// not a normal user-chosen size.
    ///
    /// Why: maximize() can dispatch its Resized event before is_maximized()
    /// flips to true, so without this guard a maximized window would be
    /// persisted with work-area-sized bounds as the "normal" geometry,
    /// corrupting the real normal size. It also self-heals store entries
    /// written that way by older versions.
    fn maximize_sized(&self, width: f64, height: f64) -> bool {
        width >= self.work_w && height >= self.work_h
    }

    /// True when the given logical coordinates fall within this monitor,
    /// allowing a small negative-direction margin.
    fn contains_point(&self, x: f64, y: f64) -> bool {
        // Why: Windows has an invisible resize border (~7 physical px), so a
        // window snapped to the screen's left/top edge reports a slightly
        // negative outer_position. Strictly rejecting that marks the saved
        // geometry as "offscreen" and falls back to defaults, losing both
        // size and position restore (surfaces after Win+arrow snap or
        // un-maximize). Allow a small physical-px margin in the negative
        // direction to tolerate this.
        let margin = Self::OFFSCREEN_MARGIN_PHYSICAL_PX / self.scale;
        x >= self.x - margin && x < self.x + self.w && y >= self.y - margin && y < self.y + self.h
    }

    /// True when the given logical dimensions fit within this monitor.
    fn fits(&self, width: f64, height: f64) -> bool {
        width <= self.w && height <= self.h
    }
}

/// Converts the app's monitors into logical-coordinate rects.
// Why coverage(off): queries the OS monitor configuration — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
fn monitor_rects(app: &AppHandle) -> Vec<MonitorRect> {
    available_monitors(app)
        .iter()
        .map(MonitorRect::from_tauri)
        .collect()
}

/// Returns true if the given logical dimensions are at least as large as some
/// monitor's work area — see [`MonitorRect::maximize_sized`] for the rationale.
// Why coverage(off): compares against live OS monitor rects — injection cost outweighs value (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
fn is_maximize_sized(app: &AppHandle, width: f64, height: f64) -> bool {
    monitor_rects(app)
        .iter()
        .any(|m| m.maximize_sized(width, height))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn monitor(x: f64, y: f64, w: f64, h: f64, work_w: f64, work_h: f64) -> MonitorRect {
        MonitorRect {
            x,
            y,
            w,
            h,
            work_w,
            work_h,
            scale: 1.0,
        }
    }

    #[test]
    fn window_title_includes_version() {
        // Profile-dependent wrapper: assert against the same flag the test
        // binary was built with (cargo test runs debug, so the prefix is on).
        assert_eq!(
            window_title("1.57.0"),
            compose_window_title("1.57.0", cfg!(debug_assertions))
        );
    }

    #[test]
    fn compose_window_title_without_dev_prefix() {
        assert_eq!(
            compose_window_title("1.57.0", false),
            "Bilibili Downloader v1.57.0"
        );
    }

    #[test]
    fn compose_window_title_with_dev_prefix() {
        assert_eq!(
            compose_window_title("1.57.0", true),
            "(dev) Bilibili Downloader v1.57.0"
        );
    }

    #[test]
    fn splash_url_first_run_uses_setup_mode() {
        assert_eq!(splash_url(None, None, None), "splashscreen?setup=1");
        // Setup mode wins over saved theme/preset (first run has neither).
        assert_eq!(
            splash_url(None, Some(Theme::Dark), Some("catppuccin")),
            "splashscreen?setup=1"
        );
    }

    #[test]
    fn splash_url_appends_theme_only_for_dark() {
        assert_eq!(
            splash_url(Some("ja"), Some(Theme::Dark), None),
            "splashscreen?lang=ja&theme=dark"
        );
        // Light / unset theme omit the param: the frontend defaults to light.
        assert_eq!(
            splash_url(Some("ja"), Some(Theme::Light), None),
            "splashscreen?lang=ja"
        );
        assert_eq!(splash_url(Some("en"), None, None), "splashscreen?lang=en");
    }

    #[test]
    fn splash_url_appends_preset_for_non_default_presets() {
        // Unset or bilibili preset omits the param: the frontend
        // defaults to bilibili.
        assert_eq!(splash_url(Some("ja"), None, None), "splashscreen?lang=ja");
        assert_eq!(
            splash_url(Some("ja"), None, Some("bilibili")),
            "splashscreen?lang=ja"
        );
        assert_eq!(
            splash_url(Some("ja"), Some(Theme::Dark), Some("bilibili-blue")),
            "splashscreen?lang=ja&theme=dark&preset=bilibili-blue"
        );
        assert_eq!(
            splash_url(Some("ja"), Some(Theme::Light), Some("bilibili-blue")),
            "splashscreen?lang=ja&preset=bilibili-blue"
        );
        assert_eq!(
            splash_url(Some("ja"), None, Some("catppuccin")),
            "splashscreen?lang=ja&preset=catppuccin"
        );
    }

    #[test]
    fn maximize_sized_compares_against_work_area() {
        let m = monitor(0.0, 0.0, 1920.0, 1080.0, 1920.0, 1040.0);
        // Exactly work-area sized -> treated as maximized
        assert!(m.maximize_sized(1920.0, 1040.0));
        assert!(m.maximize_sized(2000.0, 1100.0), "oversized counts too");
        // Normal user sizes stay below the work area
        assert!(!m.maximize_sized(1919.0, 1040.0));
        assert!(!m.maximize_sized(1920.0, 1039.0));
    }

    #[test]
    fn contains_point_allows_negative_border_margin() {
        let mut m = monitor(0.0, 0.0, 1920.0, 1080.0, 1920.0, 1040.0);
        m.scale = 2.0;
        // 16 physical px at scale 2 -> 8 logical px of tolerance
        assert!(m.contains_point(-7.9, 0.0), "snap border tolerated");
        assert!(!m.contains_point(-8.1, 0.0), "beyond margin rejected");
        assert!(m.contains_point(100.0, 100.0));
        assert!(!m.contains_point(2000.0, 100.0));

        // Scale 1.0 widens the logical tolerance to the full 16 px
        let base = monitor(0.0, 0.0, 1920.0, 1080.0, 1920.0, 1040.0);
        assert!(base.contains_point(-15.9, 0.0));
        assert!(!base.contains_point(-16.1, 0.0));
    }

    #[test]
    fn contains_point_uses_strict_upper_bound() {
        let m = monitor(0.0, 0.0, 100.0, 100.0, 100.0, 100.0);
        // Right/bottom edges are exclusive
        assert!(!m.contains_point(100.0, 0.0));
        assert!(!m.contains_point(0.0, 100.0));
        assert!(m.contains_point(99.9, 99.9));
    }

    #[test]
    fn fits_checks_full_monitor_size() {
        let m = monitor(0.0, 0.0, 1920.0, 1080.0, 1920.0, 1040.0);
        assert!(m.fits(1920.0, 1080.0), "full size fits");
        assert!(m.fits(800.0, 600.0));
        assert!(!m.fits(1921.0, 1080.0));
        assert!(!m.fits(1920.0, 1081.0));
    }
    // ---- R7: validate_geometry decision core ----

    fn geo(x: f64, y: f64, w: f64, h: f64, maximized: bool) -> WindowGeometry {
        WindowGeometry {
            x,
            y,
            width: w,
            height: h,
            maximized,
        }
    }

    fn one_monitor() -> Vec<MonitorRect> {
        vec![monitor(0.0, 0.0, 1920.0, 1080.0, 1920.0, 1040.0)]
    }

    #[test]
    fn validate_geometry_clamps_to_minimum_size() {
        let out =
            validate_geometry(geo(10.0, 10.0, 100.0, 80.0, false), &one_monitor(), None).unwrap();
        assert_eq!(out.width, MIN_WIDTH);
        assert_eq!(out.height, MIN_HEIGHT);
    }

    #[test]
    fn validate_geometry_self_heals_maximized_work_area_sized_bounds() {
        // maximized:true + work-area-sized: restore target becomes the
        // centered default, not a taskbar-covering "normal" window.
        let out = validate_geometry(
            geo(0.0, 0.0, 1920.0, 1040.0, true),
            &one_monitor(),
            Some((1920.0, 1040.0, 0.0, 0.0)),
        )
        .unwrap();
        assert_eq!(out.width, DEFAULT_WIDTH);
        assert_eq!(out.height, DEFAULT_HEIGHT);
        assert_eq!(out.x, (1920.0 - DEFAULT_WIDTH) / 2.0);
        assert_eq!(out.y, (1040.0 - DEFAULT_HEIGHT) / 2.0);
    }

    #[test]
    fn validate_geometry_maximized_normal_size_keeps_bounds() {
        // maximized but a normal user size: nothing to self-heal.
        let out = validate_geometry(
            geo(100.0, 50.0, 1200.0, 800.0, true),
            &one_monitor(),
            Some((1920.0, 1040.0, 0.0, 0.0)),
        )
        .unwrap();
        assert_eq!(out.width, 1200.0);
        assert_eq!(out.x, 100.0);
    }

    #[test]
    fn validate_geometry_offscreen_position_rejected() {
        // Position not on any monitor -> None (caller falls back to default).
        assert!(validate_geometry(
            geo(-5000.0, 100.0, 800.0, 600.0, false),
            &one_monitor(),
            None
        )
        .is_none());
    }

    #[test]
    fn validate_geometry_oversized_rejected_after_monitor_disconnect() {
        // No monitor fits 5000px wide -> None.
        assert!(
            validate_geometry(geo(0.0, 0.0, 5000.0, 4000.0, false), &one_monitor(), None).is_none()
        );
    }

    #[test]
    fn validate_geometry_no_monitors_rejects() {
        assert!(validate_geometry(geo(0.0, 0.0, 800.0, 600.0, false), &[], None).is_none());
    }

    #[test]
    fn validate_geometry_valid_round_trips() {
        let input = geo(120.0, 80.0, 1280.0, 720.0, false);
        let out = validate_geometry(input.clone(), &one_monitor(), None).unwrap();
        assert_eq!(out.x, 120.0);
        assert_eq!(out.width, 1280.0);
        assert!(!out.maximized);
    }

    // ---- minimized-window corruption guard ----

    #[test]
    fn prev_geometry_or_default_keeps_plausible_saved_geometry() {
        // Plausible entries pass through untouched, maximized flag included.
        let input = geo(100.0, 50.0, 1200.0, 800.0, true);
        assert_eq!(prev_geometry_or_default(Some(input.clone())), input);

        // Exactly min-sized entries are plausible too (>= is inclusive):
        // DEFAULT itself is MIN_WIDTH x MIN_HEIGHT, and rejecting such an
        // entry would silently drop its saved position.
        let min_sized = geo(100.0, 50.0, MIN_WIDTH, MIN_HEIGHT, false);
        assert_eq!(prev_geometry_or_default(Some(min_sized.clone())), min_sized);
    }

    #[test]
    fn prev_geometry_or_default_replaces_implausible_entries_with_default() {
        // Windows minimized-window sentinel snapshot (observed on disk:
        // 0x0 bounds at logical -21333 = physical -32000 at scale 1.5).
        let sentinel = prev_geometry_or_default(Some(geo(-21333.3, -21333.3, 0.0, 0.0, true)));
        assert_eq!(sentinel, WindowGeometry::DEFAULT);

        // Sub-minimum bounds only are also implausible.
        let tiny = prev_geometry_or_default(Some(geo(10.0, 10.0, 500.0, 400.0, true)));
        assert_eq!(tiny, WindowGeometry::DEFAULT);

        // Mixed dimensions: width plausible, height sub-minimum. Both
        // sides of the && must hold — an `||` regression would let this
        // half-corrupted entry propagate.
        assert_eq!(
            prev_geometry_or_default(Some(geo(10.0, 10.0, 1200.0, 100.0, true))),
            WindowGeometry::DEFAULT
        );

        // NaN comparisons are false, so a NaN dimension always falls back
        // and can never leak into the persisted store (serde_json would
        // serialize it as null).
        assert_eq!(
            prev_geometry_or_default(Some(geo(0.0, 0.0, f64::NAN, MIN_HEIGHT, true))),
            WindowGeometry::DEFAULT
        );

        // Missing entry falls back to defaults.
        assert_eq!(prev_geometry_or_default(None), WindowGeometry::DEFAULT);
    }

    // ---- PR⑩: settings-backed theme read (issue #646) ----

    #[test]
    fn read_window_theme_at_reads_saved_theme() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("settings.json");
        std::fs::write(
            &path,
            // language is a required Settings field — without it the whole
            // file fails to deserialize and the theme read yields None.
            serde_json::json!({"language": "en", "theme": "dark"}).to_string(),
        )
        .unwrap();
        assert_eq!(read_window_theme_at(&path), Some(Theme::Dark));

        std::fs::write(
            &path,
            serde_json::json!({"language": "en", "theme": "light"}).to_string(),
        )
        .unwrap();
        assert_eq!(read_window_theme_at(&path), Some(Theme::Light));
    }

    #[test]
    fn read_window_theme_at_missing_file_or_unset_theme_is_none() {
        let dir = tempfile::tempdir().unwrap();
        // Absent settings file.
        assert_eq!(
            read_window_theme_at(&dir.path().join("absent.json")),
            None,
            "no settings file -> no theme"
        );

        // File without a theme key.
        let path = dir.path().join("settings.json");
        std::fs::write(&path, r#"{"language": "en"}"#).unwrap();
        assert_eq!(read_window_theme_at(&path), None, "unset theme -> None");
    }

    #[test]
    fn is_e2e_background_defaults_false_in_unit_tests() {
        // Unit CI never sets E2E_BACKGROUND; asserting only the unset case
        // keeps the test safe under parallel env mutation (same shape as
        // qr_login's is_e2e_testing test).
        if std::env::var("E2E_BACKGROUND").is_err() {
            assert!(!is_e2e_background());
        }
    }

    #[test]
    fn keeps_splash_in_e2e_only_for_a_first_run_under_the_local_harness() {
        assert!(keeps_splash_in_e2e(true, true));
        assert!(!keeps_splash_in_e2e(true, false));
        assert!(!keeps_splash_in_e2e(false, true));
    }
}
