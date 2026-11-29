/**
 * Behind the TrustBand numbers. Shared by scripts/fetch-stats.mjs (build
 * time) and TrustBand.astro (client-side refresh), so the paging, the
 * asset filter and the rounding exist once.
 */

// Installer packages only: signatures, archives and the updater manifest are
// not downloads of the app
const INSTALLER_EXTENSION = /\.(?:exe|msi|dmg|deb|rpm|appimage|zip)$/i;

const RELEASES_API =
  "https://api.github.com/repos/j4rviscmd/bilibili-downloader-gui/releases";
const PER_PAGE = 100;
const MAX_PAGES = 5;
const TIMEOUT_MS = 8000;

const requestReleases = (perPage: number, page: number) =>
  fetch(`${RELEASES_API}?per_page=${perPage}&page=${page}`, {
    headers: { Accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

export interface GithubRelease {
  tag_name: string;
  assets: { name: string; download_count?: number }[];
}

export interface Stats {
  source: "live" | "fallback";
  fetchedAt: string;
  installerDownloads: number;
  releases: number;
  latestTag: string;
}

export interface ReleaseSummary {
  latestTag: string;
  releases: number;
}

export const isInstallerAsset = (name: string): boolean =>
  INSTALLER_EXTENSION.test(name ?? "");

/** Sums the download counts of the installer assets of every release. */
export function sumInstallerDownloads(releases: GithubRelease[]): number {
  return releases.reduce(
    (total, release) =>
      total +
      release.assets.reduce(
        (sum, asset) =>
          sum +
          (isInstallerAsset(asset.name) ? (asset.download_count ?? 0) : 0),
        0,
      ),
    0,
  );
}

/** Rounds down to the nearest thousand so a tile never overstates. */
export const floorToThousands = (n: number): number =>
  Math.floor(n / 1000) * 1000;

export async function fetchReleases(): Promise<GithubRelease[]> {
  const releases: GithubRelease[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await requestReleases(PER_PAGE, page);
    if (!response.ok) {
      throw new Error(`GitHub API responded ${response.status}`);
    }
    const batch = await response.json();
    if (!Array.isArray(batch)) {
      throw new Error("GitHub API returned no release list");
    }
    releases.push(...batch);
    // A page shorter than the page size is the last one
    if (batch.length < PER_PAGE) break;
  }
  if (releases.length === 0) {
    throw new Error("GitHub API returned no releases");
  }
  return releases;
}

export function buildStats(releases: GithubRelease[]): Stats {
  return {
    source: "live",
    fetchedAt: new Date().toISOString(),
    installerDownloads: sumInstallerDownloads(releases),
    releases: releases.length,
    latestTag: releases[0].tag_name,
  };
}

export async function fetchReleaseSummary(): Promise<ReleaseSummary> {
  // Why: per_page=1 keeps the visitor's payload tiny (~4KB gzipped) instead of
  // the multi-MB full release list (docs/README.md, "Download stats")
  const response = await requestReleases(1, 1);
  if (!response.ok) {
    throw new Error(`GitHub API responded ${response.status}`);
  }
  const batch = await response.json();
  if (!Array.isArray(batch) || batch.length === 0) {
    throw new Error("GitHub API returned no releases");
  }
  // Why: the total release count is the rel="last" page number, so no second
  // request is needed; GitHub omits the Link header when one page holds all
  // releases, and then the single fetched release is the count
  const last = response.headers
    .get("Link")
    ?.match(/[?&]page=(\d+)>; rel="last"/);
  return {
    latestTag: batch[0].tag_name,
    releases: last ? Number(last[1]) : batch.length,
  };
}

export function applyReleaseSummary(
  root: ParentNode,
  summary: ReleaseSummary,
  lang: string,
): void {
  const number = new Intl.NumberFormat(lang);
  const text = {
    releases: number.format(summary.releases),
    latest: summary.latestTag,
  };
  for (const [name, value] of Object.entries(text)) {
    const element = root.querySelector(`[data-stat-value="${name}"]`);
    if (element) element.textContent = value;
  }
}
