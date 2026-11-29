// Generates docs/src/data/stats.generated.json from the GitHub Releases API
// (installer download count, release count, latest tag) for the TrustBand
// tiles. npm runs this through the predev and prebuild hooks, right after
// sync-theme-presets.mjs; the output is git-ignored.
//
// Why a fallback instead of a failure: a rate-limited or unreachable API must
// not break the docs build, so the committed src/data/stats.json is written
// with source "fallback" and a one-line warning on stderr (docs/README.md,
// "Download stats"). Only the fetch itself is guarded, so a bug in this file
// or a broken fallback still fails loudly.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
// The pure helpers live in src/lib so TrustBand.astro shares the same rules
import {
  floorToThousands,
  isInstallerAsset,
  sumInstallerDownloads,
} from "../src/lib/stats.ts";

export { floorToThousands, isInstallerAsset, sumInstallerDownloads };

const here = dirname(fileURLToPath(import.meta.url));
const FALLBACK = resolve(here, "../src/data/stats.json");
const OUTPUT = resolve(here, "../src/data/stats.generated.json");

const API =
  "https://api.github.com/repos/j4rviscmd/bilibili-downloader-gui/releases";
const PER_PAGE = 100;
const MAX_PAGES = 5;
const TIMEOUT_MS = 8000;

async function fetchReleases() {
  const releases = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await fetch(`${API}?per_page=${PER_PAGE}&page=${page}`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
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

async function main() {
  let releases;
  try {
    releases = await fetchReleases();
  } catch (error) {
    console.warn(
      `fetch-stats: GitHub API unavailable (${error.message}); writing src/data/stats.json as the fallback`,
    );
  }
  const stats = releases
    ? {
        source: "live",
        fetchedAt: new Date().toISOString(),
        installerDownloads: sumInstallerDownloads(releases),
        releases: releases.length,
        latestTag: releases[0].tag_name,
      }
    : { source: "fallback", ...JSON.parse(readFileSync(FALLBACK, "utf8")) };
  writeFileSync(OUTPUT, `${JSON.stringify(stats, null, 2)}\n`);
  console.log(
    `Wrote ${OUTPUT}: source ${stats.source}, ${stats.installerDownloads} installer downloads, ${stats.releases} releases, latest ${stats.latestTag}`,
  );
}

if (import.meta.main) main();
