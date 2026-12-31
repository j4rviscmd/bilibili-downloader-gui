#!/usr/bin/env bash
# Classify changed paths into path groups and write them as GitHub Actions outputs.
# Reads changed paths (one per line) on stdin. WORKFLOW_FILE names the caller
# workflow. --force marks every group as changed (non-PR events have no base diff).
set -euo pipefail

rust=false
app=false
forced=false
[ "${1:-}" = "--force" ] && forced=true
while IFS= read -r path || [ -n "$path" ]; do
  [ -z "$path" ] && continue
  case "$path" in
    src-tauri/*) rust=true ;;
  esac
  # Why docs/, .github/ and *.md are excluded from app except docs JS/TS
  # (root tests import docs/src/lib and docs/scripts): app-only checks skip them
  # (AGENTS.md, Path-gated jobs)
  case "$path" in
    docs/*.ts | docs/*.tsx | docs/*.js | docs/*.mjs) app=true ;;
    docs/* | .github/* | *.md) ;;
    *) app=true ;;
  esac
  # Why forcing on classifier/workflow changes: every job must exercise a gate
  # change, otherwise a broken workflow or classifier could skip its own
  # validation (AGENTS.md, Path-gated jobs)
  case "$path" in
    .github/actions/changed-paths/* | "${WORKFLOW_FILE:-}") forced=true ;;
  esac
done
if [ "$forced" = true ]; then
  rust=true
  app=true
fi
# Note: falls back to stdout when the script runs locally without Actions
out="${GITHUB_OUTPUT:-/dev/stdout}"
printf 'rust=%s\napp=%s\n' "$rust" "$app" >> "$out"
