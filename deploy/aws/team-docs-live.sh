#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"
log=$(mktemp /srv/night-shift/launcher-logs/team-docs-XXXXXXXX.log)
stage=initializing
record() {
  printf '%s %s\n' "$(date -u '+%FT%TZ')" "$1" | tee -a "$log" >&2
}
trap 'rc=$?; record "exit=$rc stage=$stage"' EXIT
record "startup user=$(id -un)"
if [[ $(id -un) != ubuntu ]]; then
  record "Run this command as ubuntu using sudo -iu ubuntu."
  exit 2
fi
export SONAR_HOST_URL=https://sonarcloud.io
export SONAR_ORGANIZATION=nevereverkd
export SONAR_PROJECT_KEY=nevereverkd_vibe_to_production
stage=preflight
cd /srv/night-shift/repo
for executable in node git gh tirion sonar-scanner; do
  if ! command -v "$executable" >/dev/null; then
    record "Missing executable: $executable"
    exit 2
  fi
done
test -r scripts/verified-fixes.mjs
test -w .
stage=github-token-prompt
record "Waiting for GitHub token in the Session Manager terminal."
if ! read -rsp 'Repository-scoped GitHub token: ' GH_TOKEN </dev/tty; then
  record "Could not read GitHub token from terminal."
  exit 2
fi
printf '\n'
test -n "$GH_TOKEN" || { record "GitHub token was empty."; exit 2; }
stage=sonar-token-prompt
record "Waiting for SonarQube token in the Session Manager terminal."
if ! read -rsp 'SonarQube analysis token: ' SONAR_TOKEN </dev/tty; then
  record "Could not read SonarQube token from terminal."
  exit 2
fi
printf '\n'
test -n "$SONAR_TOKEN" || { record "SonarQube token was empty."; exit 2; }
export GH_TOKEN SONAR_TOKEN
stage=workflow
mkdir -p /srv/night-shift/repo/runs
if [[ $# -eq 0 ]]; then
  run=$(mktemp -d /srv/night-shift/repo/runs/verified-XXXXXXXX)
  NIGHT_SHIFT_RESUME_DIR=${run##*/}
elif [[ $# -eq 1 && $1 =~ ^verified-[A-Za-z0-9]+$ && -d /srv/night-shift/repo/runs/$1 ]]; then
  NIGHT_SHIFT_RESUME_DIR=$1
else
  record "Supply an existing verified run ID to resume."
  exit 2
fi
export NIGHT_SHIFT_RESUME_DIR
record "Run ID: $NIGHT_SHIFT_RESUME_DIR"
record "Starting team docs workflow. Startup log: $log"
# Keep subprocess output out of startup logs and terminal logging.
if flock -n "runs/$NIGHT_SHIFT_RESUME_DIR/.worker.lock" node scripts/verified-fixes.mjs --trusted-repo \
  https://github.com/nevereverkd/vibe_to_production.git sachin/shared-fix-plan docs \
  >/dev/null 2>&1; then
  stage=completed
else
  rc=$?
  record "Workflow exited with status $rc. Check its run report or attempt directory."
  exit "$rc"
fi
