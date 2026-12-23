#!/usr/bin/env bash
set -euo pipefail
if (( $# < 3 )); then
  echo "Usage: scan.sh <GitHub HTTPS URL> <full commit SHA> <docs|dependencies|performance> [...]" >&2
  exit 2
fi
repo=$1
commit=$2
shift 2
[[ $repo =~ ^https://github\.com/[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+$ && $commit =~ ^[a-f0-9]{40}$ ]] || exit 2
for plugin in "$@"; do
  case "$plugin" in docs|dependencies|performance) ;; *) echo "Unknown plugin: $plugin" >&2; exit 2 ;; esac
done
umask 077
run=$(mktemp -d /srv/night-shift/scan-XXXXXXXX)
git clone --no-checkout -- "$repo" "$run/app"
git -C "$run/app" checkout --detach "$commit"
cd "$run"
printf '%s\n%s\n' "$repo" "$commit" > source.txt
status=0
for plugin in "$@"; do
  node "/srv/night-shift/repo/dist/plugins/$plugin/cli.js" "$run/app" > "$plugin.json" || status=1
done
printf 'Reports and source commit: %s\n' "$run"
exit "$status"
