/**
 * Centralized CSS selectors for bilibili-downloader-gui E2E tests.
 *
 * Selectors are derived from actual DOM attributes in the codebase:
 * - data-slot attributes from shadcn/ui / Radix UI primitives
 * - data-part-list / data-part-index custom attributes
 * - data-testid attributes on custom components (e.g. SplashScreen)
 * - aria-label attributes on navigation buttons
 * - Standard HTML attributes (input[name], [role="alert"])
 */

// -- Splash Screen --

/**
 * Splash screen overlay container shown during app initialization.
 *
 * Uses `data-testid` so the selector is decoupled from CSS classes that vary
 * across the splash screen's rendering states (language setup, animation).
 */
export const INIT_CONTAINER = '[data-testid="splash-screen"]'

// Why: structural hooks for the splash language setup, added for the
// first-run local E2E (issue #977) — the local suite matches structural
// attributes only and the UI renders in the OS/dev language, so text
// matching is unusable here.
export const SETUP_LANGUAGE_SELECT = '[data-testid="setup-language-select"]'
export const SETUP_LANGUAGE_CONTINUE = '[data-testid="setup-language-continue"]'

// -- Sidebar --

/** Root sidebar element rendered by shadcn/ui. */
export const SIDEBAR = '[data-slot="sidebar"]'

/** Sidebar navigation menu area (typically the header section). */
export const SIDEBAR_HEADER = '[data-slot="sidebar-menu"]'

/** Sidebar footer section containing the settings and collapse-toggle buttons. */
export const SIDEBAR_FOOTER = '[data-slot="sidebar-footer"]'

// Navigation buttons (aria-labels from i18n en.json)

/** Sidebar navigation button for the URL search page, by testid: the
 * local-real suite runs in the developer's language, where the localized
 * aria-label differs. */
export const NAV_SEARCH = '[data-testid="nav-search"]'

/** Sidebar navigation button for the logo watermark removal page (same
 * i18n-proof testid rationale as NAV_SEARCH). */
export const NAV_DELOGO = '[data-testid="nav-delogo"]'

/** Sidebar navigation button for the downloads (queue) page. */
export const NAV_DOWNLOADS = '[aria-label="Navigate to downloads page"]'

/** Sidebar navigation button for the favorites page, by testid (i18n-proof). */
export const NAV_FAVORITE = '[data-testid="nav-favorite"]'

/** Sidebar navigation button for the watch history page, by testid (i18n-proof). */
export const NAV_WATCH_HISTORY = '[data-testid="nav-watch-history"]'

/** Sidebar navigation button for the download history page, by testid (i18n-proof). */
export const NAV_DOWNLOAD_HISTORY = '[data-testid="nav-history"]'

/** Currently active sidebar menu button (has `data-active="true"`). */
export const ACTIVE_NAV_ITEM =
  '[data-slot="sidebar-menu-button"][data-active="true"]'

// -- Logo watermark removal page (structural, i18n-proof)

/** Captured-frame stage: the drag surface and the frame `<img>`'s parent. */
export const DELOGO_STAGE = '[data-testid="delogo-stage"]'

/** One logo box drawn on the stage (count = number of boxes). */
export const DELOGO_BOX = '[data-testid="delogo-box"]'

/** Primary action: runs ffmpeg delogo and writes the output file. */
export const DELOGO_REMOVE_BUTTON = '[data-testid="delogo-remove"]'

/** Shown (not `invisible`) only after a successful run. */
export const DELOGO_REVEAL_BUTTON = '[data-testid="delogo-reveal"]'

/** Seek slider root (shadcn Slider). */
export const DELOGO_SEEK = '[data-testid="delogo-seek"]'

/** Seek slider thumb: carries aria-valuenow / aria-valuemax. */
export const DELOGO_SEEK_THUMB = `${DELOGO_SEEK} [data-slot="slider-thumb"]`

/** File picker button for the input video. */
export const DELOGO_BROWSE_BUTTON = '[data-testid="delogo-browse"]'

/** File picker button for the output video. */
export const DELOGO_CHOOSE_OUTPUT_BUTTON =
  '[data-testid="delogo-choose-output"]'

/** Undo / redo buttons for the box history. */
export const DELOGO_UNDO_BUTTON = '[data-testid="delogo-undo"]'
export const DELOGO_REDO_BUTTON = '[data-testid="delogo-redo"]'

// -- Settings

/** Visible text label of the settings button (used for text-based matching). */
export const SETTINGS_BUTTON_TEXT = 'Settings'

/** Overlay backdrop element for shadcn/ui dialog components. */
export const DIALOG_OVERLAY = '[data-slot="dialog-overlay"]'

/** Content panel of a shadcn/ui dialog. */
export const DIALOG_CONTENT = '[data-slot="dialog-content"]'

/** Title element inside a shadcn/ui dialog. */
export const DIALOG_TITLE = '[data-slot="dialog-title"]'
/** Close (×) button of a shadcn/ui dialog content. */
export const DIALOG_CLOSE = '[data-slot="dialog-close"]'

export const THEME_ONBOARDING_CTA = '[data-testid="theme-onboarding-cta"]'

// -- Home Page: URL Entry (hero / compact command bar) --

/** Text input field for entering a Bilibili video URL. */
export const URL_INPUT = 'input[name="url"]'

/** URL field on the /search page (the playlist bar has its own input). */
export const VIDEO_URL_INPUT = '#url'

/** × button in the URL field: closes the loaded video (compact bar) or clears the draft (hero). */
export const CLEAR_URL = '[data-testid="clear-url"]'

/** Headline of the empty-state URL hero. */
export const URL_HERO_TITLE = '[data-hero-title]'

/** Container element that holds the list of downloadable video parts. */
export const DATA_PART_LIST = '[data-part-list]'

/**
 * Returns a CSS selector for a specific video part card by its zero-based index.
 *
 * @param index - Zero-based index of the video part (e.g. `0` for the first part)
 * @returns CSS selector string targeting the `[data-part-index]` attribute
 *
 * @example
 * ```typescript
 * const firstPart = await browser.$(DATA_PART_INDEX(0))
 * ```
 */
export const DATA_PART_INDEX = (index: number) => `[data-part-index="${index}"]`

// -- Home Page: Login Notice --

/** Slim banner prompting the user to log in for additional benefits. */
export const LOGIN_NOTICE = '[data-login-notice]'

/** Primary text inside the login notice. */
export const LOGIN_NOTICE_TEXT = '[data-login-notice-text]'

/** Login hyperlink inside the login notice (opens the login dialog). */
export const LOGIN_NOTICE_LINK = `${LOGIN_NOTICE_TEXT} button`

// -- Download Button --

/** Download button of the /search bottom dock (enabled after video parts are loaded and selected). */
export const DOWNLOAD_BUTTON = '[data-testid="download-button"]'

/**
 * The DownloadButton instance in the bottom dock. Exactly one
 * DownloadButton renders on the page (the duplicated header/footer
 * buttons were consolidated into the dock); scoping to the dock keeps
 * the selector unambiguous.
 */
export const DOWNLOAD_DOCK_BUTTON = `[data-download-dock] ${DOWNLOAD_BUTTON}`

// -- Download Session UI --

/**
 * Queue bottom bar. Exists exactly while the download queue is draining —
 * AnimatedSection unmounts the subtree once everything settles.
 */
export const QUEUE_BOTTOM_BAR = '[data-testid="queue-bottom-bar"]'

// -- /downloads: flat sectioned queue (issue #691) --

/**
 * Part row by effective status (pending/running/cancelling/done/…).
 *
 * Scoped out of [data-part-list]: the /search part cards carry data-status
 * badges too, and PersistentPageLayout keeps every visited page mounted
 * (hidden with display:none), so after navigating to /downloads an
 * unscoped selector counts both pages' badges.
 */
export const QUEUE_ROW_BY_STATUS = (status: string) =>
  `[data-status="${status}"]:not([data-part-list] [data-status="${status}"])`

/** Per-part cancel button (text "Cancel" in the en locale). */
export const QUEUE_ROW_CANCEL = 'button=Cancel'
/** /downloads part row root, carrying `data-video-id` (status lives on its badge). */
export const QUEUE_PART_ROW = '[data-testid="queue-part-row"]'

/** /downloads toolbar: cancel every active part (disabled while merging). */
export const QUEUE_CANCEL_ALL = '[data-testid="queue-cancel-all"]'

/** /downloads toolbar: remove settled parts (enabled once any settled). */
export const QUEUE_CLEAR_FINISHED = '[data-testid="queue-clear-finished"]'

/** A displayed react-toastify toast (any variant). */
export const TOAST = '.Toastify__toast'

// -- List-page batch queueing (issue #1064) --

/** Row checkbox on favorites / download history / watch history rows. */
export const BATCH_SELECT = '[data-testid="batch-select"]'

/** Header bar shown while at least one row is selected. */
export const BATCH_BAR = '[data-testid="batch-queue-bar"]'

/** "Download" button of the batch bar. */
export const BATCH_ADD = '[data-testid="batch-queue-add"]'
/** "Select all" toggle of the batch bar. */
export const BATCH_SELECT_ALL = '[data-testid="batch-select-all"]'

/** Confirmation dialog shown before adding many videos (>= 50). */
export const BATCH_CONFIRM = '[data-testid="batch-queue-confirm"]'

/** Confirm button of that dialog. */
export const BATCH_CONFIRM_ADD = '[data-testid="batch-queue-confirm-add"]'

/** Confirm button of a batch dialog that carries a custom action label
 * (the favorites page's "remove" dialog). */
export const BATCH_CONFIRM_ACTION = '[data-testid="batch-queue-confirm-action"]'

/** Cancel button of that dialog. */
export const BATCH_CONFIRM_CANCEL = '[data-testid="batch-queue-confirm-cancel"]'

// -- Favorites add / remove (issue #1036) --

/** Star on a video card or the URL page's hero card; opens the folder picker. */
export const FAVORITE_BUTTON = '[data-testid="favorite-button"]'
/** Add-only favorite button shown inside the preview dialog. */
export const FAVORITE_ADD = '[data-testid="favorite-add"]'

/** One folder row inside the picker; `data-checked` is "true" or "false". */
export const FAVORITE_FOLDER_ROW = '[data-testid="favorite-folder-row"]'

/** The account's default folder row (`data-default`, from the API `attr` flag). */
export const FAVORITE_DEFAULT_ROW =
  '[data-testid="favorite-folder-row"][data-default="true"]'

/** Checkbox inside the default folder row. */
export const FAVORITE_FOLDER_CHECK = `${FAVORITE_DEFAULT_ROW} [role="checkbox"]`

/** Favorited-video marker on a feed card's thumbnail (only when favorited). */
export const FAVORITED_STAR = '[data-testid="favorited-star"]'

/** One row of the favorites page, tagged with the video's bvid. */
export const FAVORITE_ROW = '[data-testid="favorite-row"]'

/** Per-row "remove from favorites" control on the favorites page. */
export const FAVORITE_REMOVE = '[data-testid="favorite-remove"]'

/** Play overlay button on a row thumbnail. */
export const THUMB_PREVIEW = '[data-testid="thumb-preview"]'

/** One row of the watch history page, tagged with the video's bvid. */
export const WATCH_HISTORY_ROW = '[data-testid="watch-history-row"]'

/** One row of the download history page, tagged with the video's bvid. */
export const HISTORY_ROW = '[data-testid="history-row"]'

/** "Remove from favorites" button of the batch bar (favorites page only). */
export const BATCH_REMOVE_FAVORITES = '[data-testid="batch-remove-favorites"]'

/** "Refresh" button of the favorites page toolbar. */
export const FAVORITE_REFRESH = '[data-testid="favorite-refresh"]'

/** Bounded scroll box of a /downloads section with more than 50 rows. */
export const QUEUE_SECTION_SCROLL = '[data-testid="queue-section-scroll"]'

// -- Playlist screen (issue #1065) --

/** Root of the /playlist screen (always present once the route is active). */
export const PLAYLIST_VIEW = '[data-testid="playlist-view"]'

/** URL field of the playlist screen. */
export const PLAYLIST_URL_INPUT = '#playlist-url'

/** One video row on the playlist screen. */
export const PLAYLIST_VIDEO = '[data-testid="playlist-video"]'

/** One part row under an expanded playlist video. */
export const PLAYLIST_PART = '[data-testid="playlist-part"]'

/** Part-count toggle of a playlist video with known parts. */
export const PLAYLIST_TOGGLE_PARTS = '[data-testid="playlist-toggle-parts"]'

/** "Fetch parts" badge of a playlist video whose parts are unknown. */
export const PLAYLIST_FETCH_PARTS = '[data-testid="playlist-fetch-parts"]'

/** "Save in a folder named after the playlist" checkbox. */
export const PLAYLIST_SUBFOLDER_TOGGLE =
  '[data-testid="playlist-subfolder-toggle"]'

/** Effective save location line under the batch settings. */
export const PLAYLIST_OUTPUT_HINT = '[data-testid="playlist-output-hint"]'

/** Batch-settings card under the playlist hero, always visible. */
export const PLAYLIST_BATCH_PANEL = '[data-testid="playlist-batch-settings"]'

/** Submit button of the playlist URL bar. */
export const PLAYLIST_URL_SUBMIT = '[data-testid="playlist-url-submit"]'

/** Row action that opens the video on the URL page. */
export const PLAYLIST_OPEN_IN_SEARCH = '[data-testid="playlist-open-in-search"]'

/** Show remaining parts link under an expanded playlist video. */
export const PLAYLIST_SHOW_MORE_PARTS =
  '[data-testid="playlist-show-more-parts"]'

/** Video-quality target trigger inside the playlist batch settings. */
export const PLAYLIST_QUALITY_TRIGGER =
  '[data-testid="playlist-batch-settings"] [data-testid="batch-quality-trigger"]'

/** Audio-quality target trigger inside the playlist batch settings. */
export const PLAYLIST_AUDIO_TRIGGER =
  '[data-testid="playlist-batch-settings"] [data-testid="batch-audio-trigger"]'

/** Subtitle menu trigger inside the playlist batch settings. */
export const PLAYLIST_SUBTITLE_TRIGGER =
  '[data-testid="playlist-batch-settings"] [data-testid="batch-subtitle-trigger"]'

/** Subtitle mode menu item (off / soft / hard) by mode. */
export const PLAYLIST_SUBMODE = (mode: string) =>
  `[data-testid="batch-submode-${mode}"]`

/** Output-folder picker button inside the playlist batch settings. */
export const PLAYLIST_OUTPUT_DIR_BUTTON =
  '[data-testid="playlist-batch-settings"] [data-testid="batch-output-dir-button"]'

/** "Back to the settings folder" link shown while an override is active. */
export const PLAYLIST_OUTPUT_DIR_RESET =
  '[data-testid="playlist-batch-settings"] [data-testid="batch-output-dir-reset"]'

/** "Collection: …" link on a video that belongs to a 合集. */
export const COLLECTION_LINK = '[data-testid="collection-link"]'

/** App-bar back button. */
export const APPBAR_BACK = '[data-testid="history-back"]'

/**
 * Durable per-part completion block on the /downloads part rows (the
 * search-page cards carry only a status badge — issue #691).
 */
export const PART_COMPLETE = '[data-testid="part-download-complete"]'

// -- AppBar: Login --

/**
 * AppBar login button, rendered only while logged out. Carries a testid
 * because its label is localized (local-e2e suite rule).
 */
export const APPBAR_LOGIN_BUTTON = '[data-testid="appbar-login-button"]'

// -- AppBar: User name --

/**
 * Logged-in AppBar user name (masked display). Hovering it opens the
 * tooltip that shows the full name and its copy button. Carries a testid
 * because the name is masked user data.
 */
export const APPBAR_USER_NAME = '[data-testid="appbar-user-name"]'

/**
 * Copy button inside the AppBar user-name tooltip (visible only while the
 * tooltip is open). `data-copied="true"` while the copy confirmation shows.
 */
export const APPBAR_USER_COPY = '[data-testid="appbar-user-copy"]'

// -- Login Dialog --

/**
 * Login dialog tab triggers (QRCodeLoginDialog), in tab order. Radix tabs
 * render no value attribute, so each trigger carries a testid.
 */
export const LOGIN_TAB_FIREFOX = '[data-testid="login-tab-firefox"]'
export const LOGIN_TAB_QR = '[data-testid="login-tab-qr"]'
export const LOGIN_TAB_MANUAL = '[data-testid="login-tab-manual"]'

// -- Subtitle Export --

/** Sidebar navigation button for the subtitle export page (same
 * i18n-proof testid rationale as NAV_SEARCH). */
export const NAV_SUBTITLE_EXPORT = '[data-testid="nav-subtitle-export"]'

export const SUBTITLE_EXPORT_URL = '[data-testid="subtitle-export-url"]'

/** Loads the video and every part's subtitle lists. */
export const SUBTITLE_EXPORT_LOAD = '[data-testid="subtitle-export-load"]'

/** Part checkbox of the subtitle export page, per part cid. */
export const SUBTITLE_EXPORT_PART = (cid: number) =>
  `[data-testid="subtitle-export-part-${cid}"]`

/** Language checkbox under a part, per part cid and language code. */
export const SUBTITLE_EXPORT_LANGUAGE = (cid: number, lan: string) =>
  `[data-testid="subtitle-export-lan-${cid}-${lan}"]`

/** Clears the loaded video, the selection and the results. */
export const SUBTITLE_EXPORT_CLEAR = '[data-testid="subtitle-export-clear"]'

/** Output folder picker (the shared OutputDirPicker inside this page). */
export const SUBTITLE_EXPORT_PICK_DIR =
  '[data-testid="subtitle-export-output-dir"] [data-testid="batch-output-dir-button"]'

/** Present once every part's subtitle list finished loading. */
export const SUBTITLE_EXPORT_PARTS_READY =
  '[data-testid="subtitle-export-parts"][data-loading="false"]'

/** Primary action: writes one SRT per selected (part, language). */
export const SUBTITLE_EXPORT_SAVE = '[data-testid="subtitle-export-save"]'

/** Reveals the first saved file in the OS file manager. */
export const SUBTITLE_EXPORT_REVEAL = '[data-testid="subtitle-export-reveal"]'

/** Per-language result badge of a successfully written file. */
export const SUBTITLE_EXPORT_RESULT_SAVED =
  '[data-testid^="subtitle-export-result-"][data-status="saved"]'

/** Per-language result badge of a failed file. */
export const SUBTITLE_EXPORT_RESULT_FAILED =
  '[data-testid^="subtitle-export-result-"][data-status="failed"]'
