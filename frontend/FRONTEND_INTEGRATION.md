# Frontend integration

## Repositories reviewed

- NightShift main at `7e464f99f4e2b062eafeb5a967a8c84fc83850a8`. Read TEAM_HANDOFF, root reporting, workflow and plugin contracts, and the separate audit-core CLI, report and inventory structures. Root review writes a different report shape. [Team handoff](https://github.com/nevereverkd/vibe_to_production/blob/main/TEAM_HANDOFF.md)
- Sachin's branch at `795f1090da8baafd722021f844a44f3a42540adf`. Compared the fixer and policy against main. Eligibility combines configured scopes, confidence, allowlisted rules, dependencies and plugin policy. Safe plans require exact allowed paths and bounded changes. The HUD visualizes proof and policy outcomes. [Fix-plan branch](https://github.com/nevereverkd/vibe_to_production/tree/sachin/shared-fix-plan)
- ARIA at `2daf6d20c6cdf8eff16b981b265e8d01371eed4d`. Inspected the renderer, stage, background, voice UI, chat, plan, completion, task surface and app wiring. ARIA uses browser microphone capture and a Python WebSocket message protocol, with a backend Cartesia TTS path and an audio analyser. NightShift uses the installed browser speech engine and its utterance boundaries. [ARIA source](https://github.com/makekush7-netizen/AriaOSAgent/tree/main/frontend)

## Audit artifacts

`src/model.ts` type-imports NightShift's actual AuditReport, ScopeReceipt, Finding, FixPlan and VerifyResult interfaces. Runtime validation checks the artifact envelope and the fields needed by the HUD. Finding IDs are deduplicated within each imported run. Audit `fixable` is displayed as a hint, with no action attached.

The Vite middleware accepts GET `/api/nightshift/audit` and reads the operator-configured file. The browser never supplies a filesystem path. The endpoint is intended for a trusted loopback presentation. Treat audit evidence as internal project data.

Core v2 records build/test execution, measurements, tools, scope findings, limitations and a release gate of `unverified`. It does not expose a unified browser event stream, approvals, patch diffs, provider usage, verified repair worktrees or publication receipts. Audit exports show those missing values as unavailable. Replay replays the start and artifact-finished timestamps, the only absolute event boundaries the adapter can derive safely from this report. Per-scope durations are retained without inventing timestamps or execution order.

Demo repair receipts are separate in-memory fixtures. The Conversation panel matches common questions against the selected session and navigates to its evidence with deterministic routing. Demo approval choices are transient browser state. Session setup exports an audit-only draft for an operator, using the scope configuration shape internally, with repair authorization off and placeholder runtime fields removed or null. The draft has its own schema and is for review.

## ARIA

The default local `aria2.vrm` is a VRM 1 model from pixiv VRoid Project. Its embedded terms require credit and prohibit redistribution. NightShift verifies the local file against its recorded size and digest and keeps the avatar files outside the build output.

Original file `frontend/public/AvatarSample_I.vrm`, 13,591,812 bytes, SHA-256 `bc8ab97bee638d12e5fad255c0fe46e459c772fc416e9479f68c5e0415d84f2a`. It contains 27 embedded textures, a VRM 0 humanoid rig and expression blend shapes. It contains no embedded animation clip. Attribution: pixiv VRoid Project.

The embedded metadata lists OnlyAuthor, commercial use disallowed and redistribution prohibited. Pixiv's current AvatarSample A–Z terms describe use as a VRM avatar in applications. Because the embedded metadata is more restrictive and the exact legacy binary's redistribution grant is unresolved, NightShift loads it only from a separately held local file. Confirm the rights for distributing this exact binary before bundling it. [Pixiv AvatarSample terms](https://vroid.pixiv.help/hc/ja/articles/4402394424089-AvatarSample-A-Z)

The renderer adapts ARIA's Three.js GLTFLoader → VRM flow and its breathing, blinking, expression and mouth controls. The branch uses new procedural gaze, posture, speaking, greeting and celebration poses on the stock humanoid rig. ARIA's Mixamo FBX clips are third-party animations with separate distribution terms. No FBX assets are bundled. The WebGL context persists across screens, renders with bounded pixel density, and disposes loaded resources on teardown. Reduced motion disables ambient pose movement, blink and viseme animation. Captions and text interaction work without WebGL.

Speech uses local English voices reported by the OS/browser. Captions advance on utterance completion, or on a reading timer when audio is muted or unavailable. Speech boundaries drive approximate mouth movement. Phoneme-level sync, microphone input, wake-word activation and Cartesia/AWS voice adapters are unfinished.

## Pending backend integrations

Omega live task streams and checkpoints, verified repair and PR ingestion, scheduling, cancellation, provider metrics, persisted approvals, authorized TTS and actual budget enforcement require backend contracts and representative end-to-end verification. The frontend has no execution or publishing endpoint. The live mode in this branch tracks current audit artifacts only.

## Studio update flow

Workspace stores the repository, branch and prompt in local browser storage. Attachments stay in memory unless explicitly exported as a workspace bundle. A bundle can be reopened by another installation. Release review exports a separate manifest that records the draft, scope preferences, reviewed session provenance and operator-entered hosting target. Prior audit and demo receipts remain evidence for their original session. The handoff status stays provider-required until a runtime and hosting integration are available. The application does not send files, credentials or prompts to an external service.

The Tauri wrapper uses the same desktop UI assets. Its avatar protocol serves one fixed local model chosen by the launcher or resolved from the sibling checkout. It accepts no request-supplied filesystem path. Browser and desktop verify the model identity before handing it to the renderer. The wrapper exposes no shell, repository write, or network publishing command.
