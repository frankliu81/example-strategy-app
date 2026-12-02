#!/usr/bin/env bash
# Scan files that would be pushed for secrets and private data. Run before every push.
#
# Usage: scripts/privacy-check.sh [base-ref]     (default: origin/main)
#
# Checks the files changed since <base-ref> (plus staged/working changes) for:
#   1. Generic secrets: GitHub/AWS/API tokens, private keys.
#   2. Personal patterns listed one regex per line in .secrets/private-patterns.txt
#      (gitignored): account numbers, exact share counts, anything you never want public.
#   3. Files that must never be tracked (context/, data/, .env*, .secrets/).
# Exits non-zero if anything is found.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
BASE="${1:-origin/main}"

files=$( { git diff --name-only "$BASE"...HEAD 2>/dev/null || true; git diff --name-only HEAD; git diff --name-only --cached; } | sort -u)
[[ -z "$files" ]] && { echo "privacy-check: no changed files"; exit 0; }

fail=0
forbidden=$(echo "$files" | grep -E '^(context/|data/|\.secrets/|\.env)' | grep -v '^\.env\.example$' || true)
if [[ -n "$forbidden" ]]; then echo "BLOCKED: forbidden paths:"; echo "$forbidden"; fail=1; fi

generic='github_pat_[A-Za-z0-9_]{20,}|ghp_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|aws_secret_access_key|-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-[A-Za-z0-9]{20,}|xox[bap]-[A-Za-z0-9-]{10,}'
patterns_file=.secrets/private-patterns.txt

while IFS= read -r f; do
  [[ -f "$f" ]] || continue
  [[ "$f" == "scripts/privacy-check.sh" ]] && continue   # contains the patterns themselves
  if grep -nEI "$generic" "$f" >/dev/null 2>&1; then echo "BLOCKED: possible secret in $f"; fail=1; fi
  if [[ -s "$patterns_file" ]] && grep -inEIf <(grep -v '^\s*#' "$patterns_file" | grep -v '^\s*$') "$f" >/dev/null 2>&1; then
    echo "BLOCKED: private pattern in $f (see $patterns_file)"; fail=1
  fi
done <<< "$files"

[[ -s "$patterns_file" ]] || echo "note: $patterns_file missing or empty; only generic checks ran"
if (( fail )); then echo "privacy-check: FAILED"; exit 1; fi
echo "privacy-check: OK ($(echo "$files" | wc -l | tr -d ' ') files)"
