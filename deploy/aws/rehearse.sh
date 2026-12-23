#!/usr/bin/env bash
set -euo pipefail
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"
cd /srv/night-shift
test -f bootstrap-complete
run=$(mktemp -d /srv/night-shift/run-XXXXXXXX)
mkdir "$run/app"
git -C repo archive HEAD:fixtures/inventory-app | tar -x -C "$run/app"
cd "$run/app"
node -v
npm -v
tirion --version
if npm test > "$run/before.txt" 2>&1; then echo "Expected the original test to fail"; exit 1; fi
grep -q '12 !== 36' "$run/before.txt"
tirion --build-base-model gemini-flash-lite-latest --ephemeral --mode build --prompt 'Fix the subtotal quantity bug in src/pricing.ts. Only edit this file. Keep the test intact. Run npm test yourself and report the result.' --timeout 180 --prompt-permission-mode fail-on-ask --format result-json > "$run/tirion.json" 2> "$run/tirion.log"
jq -e '.outcome.status=="completed" and .exit_code==0' "$run/tirion.json" >/dev/null
grep -Eq 'tool: shell, .*npm test' "$run/tirion.log"
cmp tests/pricing.test.mjs /srv/night-shift/repo/fixtures/inventory-app/tests/pricing.test.mjs
npm test | tee "$run/after.txt"
cd /srv/night-shift/repo
NIGHT_SHIFT_STATE_DIR="$run/checkpoint" node examples/omega-workflow.mjs "$run/app" > "$run/omega.json"
jq -e '.status=="succeeded"' "$run/omega.json" >/dev/null
echo "Review run evidence in $run"
