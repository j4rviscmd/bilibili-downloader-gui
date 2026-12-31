English | [日本語](README.ja.md) | [简体中文](README.zh.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md)

<div align="center">

# Bilibili Downloader GUI

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/app-image(searched)_en.png">
  <img src="./public/app-image(searched)_en_light.png" alt="App Image">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/app-image(url)_en.png">
  <img src="./public/app-image(url)_en_light.png" alt="App Image (Fetch by URL)">
</picture>

<img src="./public/app-image(themes)_en.webp" alt="App Image (Theme Presets)">

<img src="./public/app-demo_en.webp" alt="App Demo">

[![Windows](https://img.shields.io/badge/Windows-Supported-0078D6?style=flat&logo=data:image/svg%2bxml;base64,PHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+V2luZG93cyAxMTwvdGl0bGU+PHBhdGggZmlsbD0iIzAwQTRFRiIgZD0iTTAsMEgxMS4zNzdWMTEuMzcySDBaTTEyLjYyMywwSDI0VjExLjM3MkgxMi42MjNaTTAsMTIuNjIzSDExLjM3N1YyNEgwWm0xMi42MjMsMEgyNFYyNEgxMi42MjMiLz48L3N2Zz4=)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Windows_x64-setup.exe)
[![macOS](https://img.shields.io/badge/macOS-Supported-000000?style=flat&logo=apple&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_arm64.dmg)
[![Linux](https://img.shields.io/badge/Linux-Community_Supported-FCC624?style=flat&logo=linux&logoColor=black)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.deb)
[![Downloads](https://img.shields.io/github/downloads/j4rviscmd/bilibili-downloader-gui/total?style=flat&color=blue&logo=github&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases)<br/>
[![Latest Release](https://img.shields.io/github/v/release/j4rviscmd/bilibili-downloader-gui?style=flat&color=green&label=Latest&logo=github&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest)
[![Last Commit](https://img.shields.io/github/last-commit/j4rviscmd/bilibili-downloader-gui/main?style=flat&color=1F6FEB&label=Last%20Update&logo=git&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/commits/main)
[![CI](https://img.shields.io/github/actions/workflow/status/j4rviscmd/bilibili-downloader-gui/ci.yml?style=flat&label=CI&color=brightgreen&logo=githubactions&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/actions/workflows/ci.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/j4rviscmd/bilibili-downloader-gui/codeql.yml?style=flat&label=CodeQL&color=brightgreen&logo=githubactions&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/actions/workflows/codeql.yml)
[![CodeRabbit](https://img.shields.io/badge/CodeRabbit-AI%20Code%20Review-FF5700?logo=coderabbit&logoColor=white)](https://coderabbit.ai)
[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/j4rviscmd/bilibili-downloader-gui?style=flat&label=OpenSSF%20Scorecard)](https://scorecard.dev/viewer/?uri=github.com/j4rviscmd/bilibili-downloader-gui)
[![Codecov](https://img.shields.io/codecov/c/github/j4rviscmd/bilibili-downloader-gui?style=flat&label=Codecov&logo=codecov&logoColor=white)](https://codecov.io/gh/j4rviscmd/bilibili-downloader-gui)
[![License](https://img.shields.io/badge/License-MIT-018FF5?style=flat&logo=opensourceinitiative&logoColor=white)](LICENSE)

## Windows, macOS, and Linux Bilibili Video Downloader

No ads, no tracking. 100% free.

**Website:** [Bilibili Downloader GUI](https://j4rviscmd.github.io/bilibili-downloader-gui/) · [How-to guides](https://j4rviscmd.github.io/bilibili-downloader-gui/guides/how-to-download/)

</div>

## Installation

### Option A: Installer (recommended)

| Platform                  | Download                                                                                                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **macOS (Apple Silicon)** | [bilibili-downloader-gui_macOS_arm64.dmg](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_arm64.dmg)             |
| **macOS (Intel)**         | [bilibili-downloader-gui_macOS_x64.dmg](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_x64.dmg)                 |
| **Windows**               | [bilibili-downloader-gui_Windows_x64-setup.exe](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Windows_x64-setup.exe) |
| **Linux (deb)**           | [bilibili-downloader-gui_Linux_x64.deb](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.deb)                 |
| **Linux (AppImage)**      | [bilibili-downloader-gui_Linux_x64.AppImage](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.AppImage)       |

> [!NOTE]
> macOS builds are code-signed with a self-signed certificate (not Apple-notarized). On first launch, go to **System Settings > Privacy & Security** and click **Open Anyway**. Alternatively, run:
>
> ```bash
> xattr -dr com.apple.quarantine "/Applications/bilibili-downloader-gui.app"
> ```

> [!NOTE]
> Linux builds require glibc 2.39 or newer (Debian 13+, Ubuntu 24.04+) since
> v1.62.0, when builds moved to Ubuntu 24.04. On older distributions such as
> Ubuntu 22.04 or Debian 12, v1.62.0 and later fail to start with a
> `GLIBC_2.39 not found` error — do not update on those systems.

> [!NOTE]
> Linux is community-supported: the maintainer has no Linux environment,
> so releases are built by CI without hands-on testing. If you hit a
> Linux-specific bug, please investigate, verify the fix on your machine,
> and open a pull request.

The Windows installer offers a language selector. On first launch, choose
the application's default language before FFmpeg setup starts; the initial
selection follows your system/browser language. You can change it in Settings.

### Option B: Portable ZIP (Windows only)

The releases page also offers two portable Windows x64 ZIP editions:

- `Windows_x64-light.zip`: smaller download; installs FFmpeg on first launch.
- `Windows_x64-with-ffmpeg.zip`: includes FFmpeg, its license and upstream
  build/source notices; FFmpeg setup works without a network download.

Extract the entire ZIP before running the executable. Both editions require
Microsoft Edge WebView2 Runtime and store settings in the usual application
data directory. Bundled FFmpeg is copied to the configured library directory
and remains available after an application update.

> [!WARNING]
> ZIP editions do not update automatically. Check the
> [releases page](https://github.com/j4rviscmd/bilibili-downloader-gui/releases)
> periodically and update manually.

<!-- China-specific FFmpeg download details (npmmirror fallback, pinned
     ffmpeg-static asset, SHA-256 verification) intentionally live only in
     README.zh.md — do not re-add them here or translate them into other
     language READMEs. Developer packaging steps live in
     .github/workflows/windows-zips.yml. -->

## Features

### Download

- **High-quality video download** - Choose any quality from 8K/4K/1080p/720p/HDR10/Dolby Vision
- **Bangumi (anime & series) support** - Download anime and series episodes alongside regular videos
- **Multi-part video batch save** - Automatically download all parts of courses, series, etc.
- **Fast & stable downloads** - Auto CDN switching with automatic retry on network errors
- **Download queue** - Keep searching and queueing while downloads run;
  the queue drains on the Downloads page with up to 4 parts in parallel
  and a bottom progress bar
- **Speed limit** - Cap the download transfer rate; changes apply to
  running downloads immediately
- **Subtitle embedding** - Soft/hard subtitle selection with multi-language and AI subtitle support, plus a configurable default subtitle mode with hard-sub language priority
- **Danmaku burn-in** - Burn a video's danmaku (floating comments) into the saved video, selectable per part with batch and default settings
- **Embedded metadata** - Title, uploader, and cover art written into downloaded MP4 files so media players can show them, with per-item switches
- **Hi-Res Audio** - Dolby Atmos and Hi-Res Lossless audio quality support

### Local MP4 Tools

- **Trim** - Cut local MP4 files by start/end time (lossless stream copy or re-encode)
- **Concat** - Merge multiple MP4 files into one (auto re-encode fallback on codec mismatch)
- **Audio Extract** - Extract audio from local MP4 to MP3/M4A with bitrate presets
- **GIF / WebM Generator** - Turn a local MP4 clip into an animated GIF (256-color) or a silent WebM with width/FPS presets
- **Logo Watermark Removal** - Erase fixed-position logo watermarks from local MP4 videos by drawing one or more boxes on a captured frame (undo/redo supported; re-encodes video)
- **Rotate** - Rotate local MP4 videos by 90/180/270 degrees (fast metadata-only or frame-accurate re-encode)
- **Resolution Converter** - Downscale local MP4 videos to a preset or custom height (width follows the aspect ratio; video is re-encoded, audio is copied as-is)

### Bilibili Integration

- **Favorites** - Browse and download videos from your Bilibili favorite folders, and add or remove favorites from inside the app; select several and add them to the download queue at once
- **Collections and series** - Paste a collection or series link to list its videos, pick whole videos or individual parts, and add them to the download queue with one quality, subtitle, and folder setting
- **Uploader uploads** - Paste an uploader's space link (`https://space.bilibili.com/{mid}`) to list their uploads, load more pages as you scroll, and add selected videos to the download queue
- **Watch History** - Download videos directly from your Bilibili watch history; select several and add them to the download queue at once
- **Video Search** - Search bilibili videos by keyword in the app (no login needed), refine with sort/duration/category filters, and jump straight to download setup
- **Popular feed** - Browse the popular videos feed and your personalized "For You" recommendations
- **Subtitle Export** - Save a video's subtitles as SRT files per language without downloading the video; AI subtitles require logging in to Bilibili
- **In-app preview** - Play videos from search thumbnails to check content before downloading
- **Short URL auto-expand** - b23.tv short links automatically expand to full video URLs

### Ease of Use

- **6-language UI** - English / 日本語 / Français / Español / 中文 / 한국어
- **One-click setup** - FFmpeg auto-install with functionality validation, no manual configuration needed
- **Auto-update** - Built-in updater with signed release verification and release notes
- **History search & export** - Export download history to JSON/CSV
- **Theming** - Light/dark themes, 44 theme presets (incl. tweakcn), adjustable font size, and Google Fonts picker for the UI font
- **Toast position** - Choose where in-app toasts appear (top/bottom × left/center/right); try it with the test button in Settings → Notifications
- **OS notifications** - Get a system notification when downloads complete or fail while the window is unfocused; click the notification to bring the window back (toggle in Settings → Notifications)
- **Startup page** - Choose which page opens at launch
- **Page visibility** - Hide pages you don't use from the sidebar; hidden pages never mount, saving memory (core download pages stay fixed)
- **Close to tray** - Closing the window hides it to the tray and keeps downloads running; restore from the tray menu (toggle in Settings → General)

### Authentication Methods

- **Firefox Cookie Auto-detection** - Detects Firefox cookies for high-quality downloads without manual login
- **QR Code Login** - Scan the QR code in the app to log in
- **Manual Cookie Paste** - Paste a `Cookie` header copied from your browser's DevTools; it is verified and stored like a QR session
  - Switch between Cookie, QR, and manual login at any time

### Privacy & Security

- **Secure Credential Management** - QR code login credentials are encrypted with AES-256-GCM and stored locally. Keys are derived using Argon2id, ensuring machine-specific protection.
- **Local-only Storage** - Downloaded videos are stored only on your PC
- **No tracking** - Uses Bilibili APIs, GitHub for updates, and FFmpeg distribution hosts for setup; no telemetry

## Contributing

Issues and PRs are welcome.

Translations are also appreciated — see [CONTRIBUTING.md](./CONTRIBUTING.md) for development setup and guidelines.

## Acknowledgements

- The Tauri team and community
- OSS such as shadcn/ui, Radix UI, sonner

## License

> [!WARNING]
> This app is intended for personal and educational use. Respect the terms of service and copyright laws.<br/>
> Do not download or redistribute content without permission from rights holders.<br/>
> The authors are not responsible for any issues that may arise from the use of this software.

MIT License — see [LICENSE](./LICENSE) for details.
