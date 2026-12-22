#!/usr/bin/env bash
set -euo pipefail
umask 077
org=${1:?Supply the SonarQube Cloud organization key}
project=${2:?Supply the SonarQube Cloud project key}
run=$(mktemp -d /srv/night-shift/sonar-inventory-XXXXXXXX)
printf 'Scan record: %s\n' "$run"
exec > >(tee "$run/scan.log") 2>&1
if ! read -rsp 'SonarQube analysis token: ' SONAR_TOKEN </dev/tty || [[ -z $SONAR_TOKEN ]]; then
  printf '\nNo token received. Run this command in an interactive Session Manager shell.\n' >&2
  exit 2
fi
printf '\n'
git clone -q --no-local --no-checkout /srv/night-shift/repo "$run/source"
git -C "$run/source" checkout -q --detach 795f109
export SONAR_HOST_URL=https://sonarcloud.io
cd "$run/source"
scanner="$HOME/.local/share/night-shift-sonar/node_modules/.bin/sonar-scanner-npm"
SONAR_TOKEN="$SONAR_TOKEN" "$scanner" \
  "-Dsonar.organization=$org" "-Dsonar.projectKey=$project" \
  -Dsonar.sources=fixtures/inventory-app/src \
  -Dsonar.tests=fixtures/inventory-app/tests \
  "-Dsonar.scm.revision=$(git rev-parse HEAD)" \
  "-Dsonar.scanner.metadataFilePath=$run/report-task.txt" \
  -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=300
