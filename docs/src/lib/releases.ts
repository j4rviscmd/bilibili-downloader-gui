// Why: links go to the "latest" release via fixed-name asset copies, so the
// docs never need to know the release version (commit 99008c8)
// Caution: filenames must stay in sync with the `fixedName` entries in the
// upload-stable-assets job of .github/workflows/release.yml; renaming either
// side silently 404s the download buttons
export const RELEASES_BASE =
  "https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download";

export const RELEASE_FILES = {
  windows: "bilibili-downloader-gui_Windows_x64-setup.exe",
  macosArm64: "bilibili-downloader-gui_macOS_arm64.dmg",
  macosX64: "bilibili-downloader-gui_macOS_x64.dmg",
  linux: "bilibili-downloader-gui_Linux_x64.deb",
} as const;

export const releaseHref = (file: string) => `${RELEASES_BASE}/${file}`;
