# Security finding review

This guide adapts the static review and independent verification concepts
from [Cloudflare's security-audit skill](https://github.com/cloudflare/security-audit-skill)
for Night Shift's existing Security plugin.

1. Run the Security plugin on an authorized checkout and record the exact
   Git commit, scanner status, and file locations.
2. Review the source around each finding. Describe the expected security
   behavior, the relevant code, and the impact. Redact secrets from evidence.
3. Ask a second reviewer to independently inspect the same commit and
   classify each finding as confirmed, dismissed, or needing more information.
   Record why. If the scan is incomplete, report the limitation.
4. Recommend the smallest defensive change. Keep the existing test and
   SonarQube checks in place. Use the shared FixPlan policy for any proposed
   code change.

This is a read-only review guide. It uses source inspection and existing
scanner evidence. The Security plugin's runtime and finding format are unchanged.
