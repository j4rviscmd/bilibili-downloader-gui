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
// The fetch and the helpers live in src/lib so TrustBand.astro shares them
import { buildStats, fetchReleases } from "../src/lib/stats.ts";

const here = dirname(fileURLToPath(import.meta.url));
const FALLBACK = resolve(here, "../src/data/stats.json");
const OUTPUT = resolve(here, "../src/data/stats.generated.json");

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
    ? buildStats(releases)
    : { source: "fallback", ...JSON.parse(readFileSync(FALLBACK, "utf8")) };
  writeFileSync(OUTPUT, `${JSON.stringify(stats, null, 2)}\n`);
  console.log(
    `Wrote ${OUTPUT}: source ${stats.source}, ${stats.installerDownloads} installer downloads, ${stats.releases} releases, latest ${stats.latestTag}`,
  );
}

if (import.meta.main) main();
