# NightShift frontend progress

Local development branch `feat/nightshift-hud` in the NightShift upstream checkout. All authored application and test files live under `frontend/`.

- Inspected both repositories, the shared repair plan branch, audit receipts, ARIA source and original model metadata.
- Implemented standby, session-derived briefing, command, operations, findings and repair evidence, local demo decisions, configuration draft and evidence-driven conversation.
- Added typed audit artifact ingestion for live reads and replay from local files.
- Adapted an exact ARIA model loader with local-only asset setup and persistent rendering. Replaced separately licensed movement clips with procedural stage states.
- Added Playwright journeys, axe scan and two presentation viewport capture scripts.

See the [integration notes](FRONTEND_INTEGRATION.md) for runtime limitations and model provenance. The live production repair workflow remains a team integration milestone.

## Verification environment

A clean npm ci and the production build passed on Windows with Node 22. All eight Playwright checks passed in installed Chrome. The local preview uses the pinned ARIA VRM and the recorded Chronicler audit from the workspace. The browser suite includes native speech callbacks, a deterministic speech driver for pause/mute tests, artifact reconnect, real audit replay, axe checks and no-WebGL behavior.

Screenshots are local artifacts under screenshots/. The seven views were captured at 1366×768 and 1920×1080. The avatar imports Three.js lazily and uses the original 13.6 MB model on loopback. The build reports a 719 kB renderer chunk before compression. GPU frame pacing and different OS voice engines remain unmeasured.
## Desktop redesign

The main window has an adjacent two-column layout. Morning stats and workflow tiles occupy the left side. The original ARIA VRM occupies the right side with portrait and room cameras, drag rotation and a prompt dock. Generated terrace and studio plates are documented in ARTWORK.md. Unslop informed the design pass and the React Bits component is source-installed with its license.

The workspace persists update briefs and scope preferences, round-trips file bundles and exports a reviewed release handoff. The Tauri Windows debug executable starts the embedded interface and accepts the original local model through the file picker. Desktop packaging and the hosted deployment provider remain pending.

The desktop workflow regression suite passed all 11 checks in Chrome. The native WebView smoke check loaded the original VRM and navigated from the workspace to release review. The target captures are in screenshots/desktop/.