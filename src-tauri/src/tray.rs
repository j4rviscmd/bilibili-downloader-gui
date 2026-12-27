use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::menu::MenuBuilder;
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, CloseRequestApi, Manager};

use crate::models::settings::Settings;

const TRAY_ID: &str = "main";
const TOOLTIP: &str = "Bilibili Downloader";
const SHOW_ID: &str = "tray_show";
const QUIT_ID: &str = "tray_quit";

static TRAY_AVAILABLE: AtomicBool = AtomicBool::new(false);

pub fn should_hide_to_tray(close_to_tray: bool, tray_available: bool) -> bool {
    close_to_tray && tray_available
}

// Why coverage(off): creates, shows or hides the OS tray icon — no headless equivalent (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub fn sync_visibility(app: &AppHandle, visible: bool) {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        if visible {
            if let Err(e) = create_tray(app) {
                log::error!("[BE] Failed to create tray icon: {e}");
            }
        }
        return;
    };
    let shown = match tray.set_visible(visible) {
        Ok(()) => visible,
        Err(e) => {
            log::warn!("[BE] Failed to change tray icon visibility: {e}");
            false
        }
    };
    if !visible {
        if let Some(window) = app.get_window("main") {
            if !window.is_visible().unwrap_or(true) {
                show_main_window(app);
            }
        }
    }
    TRAY_AVAILABLE.store(shown, Ordering::Relaxed);
}

// Why coverage(off): builds the OS tray icon and menu — no headless equivalent (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
fn create_tray(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let icon = app
        .default_window_icon()
        .cloned()
        .ok_or("default window icon missing")?;
    // Note: hardcoded English — the i18n stack (react-i18next) lives in the
    // webview and cannot render native tray menu strings; same precedent as
    // the native menu bar (menu.rs).
    let menu = MenuBuilder::new(app)
        .text(SHOW_ID, "Show Window")
        .text(QUIT_ID, "Quit")
        .build()?;
    TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .tooltip(TOOLTIP)
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id().as_ref() {
            QUIT_ID => app.exit(0),
            SHOW_ID => show_main_window(app),
            _ => {}
        })
        .build(app)?;
    TRAY_AVAILABLE.store(true, Ordering::Relaxed);
    Ok(())
}

// Why coverage(off): drives the OS window (unminimize/show/focus) — no headless equivalent (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub fn show_main_window(app: &AppHandle) {
    let Some(window) = app.get_window("main") else {
        return;
    };
    let _ = window.unminimize();
    match window.show() {
        Ok(()) => log::info!("[BE] Main window shown from tray"),
        Err(e) => log::warn!("[BE] Failed to show main window from tray: {e}"),
    }
    let _ = window.set_focus();
}

// Why coverage(off): drives the OS window and the macOS webview — no headless equivalent (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub fn handle_close_requested(app: &AppHandle, api: &CloseRequestApi) -> bool {
    if !should_hide_to_tray(
        read_close_to_tray(app),
        TRAY_AVAILABLE.load(Ordering::Relaxed),
    ) {
        return false;
    }
    api.prevent_close();
    if let Some(window) = app.get_window("main") {
        let _ = window.hide();
        // Why: Windows reveal_without_focus shows via raw
        // SW_SHOWNOACTIVATE, bypassing tao's VISIBLE flag, so window.hide()
        // can no-op while the OS window stays visible; is_visible() reads
        // IsWindowVisible live (src-tauri/src/window.rs).
        #[cfg(target_os = "windows")]
        if window.is_visible().unwrap_or(false) {
            crate::window::hide_raw(&window);
        }
    }
    #[cfg(target_os = "macos")]
    crate::window::keep_webview_alive(app);
    true
}

// Why coverage(off): resolves the real app-data settings path — the logic is covered via read_close_to_tray_at tests (issue #646 policy 4).
#[cfg_attr(coverage, coverage(off))]
pub(crate) fn read_close_to_tray(app: &AppHandle) -> bool {
    read_close_to_tray_at(&crate::utils::paths::get_settings_path(app))
}

fn read_close_to_tray_at(settings_path: &Path) -> bool {
    std::fs::read_to_string(settings_path)
        .ok()
        .and_then(|content| serde_json::from_str::<Settings>(&content).ok())
        .map(|s| s.close_to_tray_enabled())
        .unwrap_or(true)
}

// Why: E2E runs in the webview, whose capabilities do not grant
// core:window:allow-close (src-tauri/capabilities/) — this debug command is a
// custom command (custom commands need no capability entry) that drives the
// real Window::close path, so the CloseRequested → hide-to-tray handler is
// exercised end to end.
// Why coverage(off): debug-only E2E seam driving the real window — no headless equivalent (issue #646 policy 4).
#[cfg(debug_assertions)]
#[cfg_attr(coverage, coverage(off))]
#[tauri::command]
pub fn request_main_window_close(app: AppHandle) -> Result<(), String> {
    app.get_window("main")
        .ok_or_else(|| "no main window".to_string())?
        .close()
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::{read_close_to_tray_at, should_hide_to_tray};

    #[test]
    fn hides_only_when_enabled_and_the_tray_exists() {
        assert!(should_hide_to_tray(true, true));
        assert!(!should_hide_to_tray(false, true));
        assert!(!should_hide_to_tray(true, false));
        assert!(!should_hide_to_tray(false, false));
    }

    #[test]
    fn reads_close_to_tray_fresh_from_the_settings_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("settings.json");

        assert!(
            read_close_to_tray_at(&path),
            "missing file keeps the default"
        );

        std::fs::write(&path, r#"{"language": "en"}"#).unwrap();
        assert!(read_close_to_tray_at(&path), "absent key keeps the default");

        std::fs::write(&path, r#"{"language": "en", "closeToTray": false}"#).unwrap();
        assert!(!read_close_to_tray_at(&path), "saved false is honored");
    }

    #[test]
    fn unreadable_settings_fall_back_to_enabled() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("settings.json");

        std::fs::write(&path, r#"{"language": "en", "closeToTray": fal"#).unwrap();
        assert!(
            read_close_to_tray_at(&path),
            "a truncated file keeps the default"
        );
    }
}
