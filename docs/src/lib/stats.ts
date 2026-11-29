/**
 * Pure helpers behind the TrustBand numbers. Shared by
 * scripts/fetch-stats.mjs (which re-exports them for the root test) and
 * TrustBand.astro, so the rounding rule exists once.
 */

// Installer packages only: signatures, archives and the updater manifest are
// not downloads of the app
const INSTALLER_EXTENSION = /\.(?:exe|msi|dmg|deb|rpm|appimage|zip)$/i;

export interface GithubRelease {
  tag_name: string;
  assets: { name: string; download_count?: number }[];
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
