# NightShift Studio

A local engineering handover for NightShift. Run from this directory with Node 22.

```powershell
npm ci --ignore-scripts
npm run dev
```

Open http://127.0.0.1:5173. **Demo** is the initial source. Start the morning briefing or open the command centre. Reports, Workspace, Pipeline and Plugins are available directly from Studio.

## Choose a local avatar

Extract the private asset archive so its files sit directly under `frontend/private-assets/`. Studio looks there first at startup and loads `aria2.vrm` by default. This directory is Git-ignored and stays outside the production bundle. Without the private directory, Studio also checks Downloads for the local models. Use **Avatar model** on the stage to switch to **AvatarSample B**, **Pink-haired ARIA**, or choose one of those VRM files manually. NightShift remembers the selection for this browser or desktop installation. Set `NIGHTSHIFT_ARIA_2_FILE` or `NIGHTSHIFT_ARIA_SAMPLE_B_FILE` before startup to use another location for either Downloads model.

Pink-haired ARIA resolves from a sibling checkout named `aria-upstream`. For another location, set `NIGHTSHIFT_ARIA_FILE` before starting Vite or the desktop executable. If the preferred model is unavailable at startup, NightShift tries the other local model before offering the picker.

```powershell
$env:NIGHTSHIFT_ARIA_FILE = (Resolve-Path '../../aria-upstream/frontend/public/AvatarSample_I.vrm').Path
npm run dev
```

Adjust the path to match the location of your ARIA checkout. The model is matched to a pinned SHA-256 digest. It remains outside the NightShift source tree and build output. See [asset provenance and terms](FRONTEND_INTEGRATION.md#aria).

## ARIA emotes

Use **Emotes** on the Studio stage to play the original AriaOSAgent clips. NightShift reads these six FBX files from `frontend/private-assets/` first, then the sibling `aria-upstream/frontend/public` directory. Set `NIGHTSHIFT_ARIA_EMOTES_DIR` before launching the browser server or desktop app if your local checkout lives elsewhere. The clips stay outside the build.

## Connect audit data

- **Replay** → **Open audit.json** imports a recorded audit into browser memory. Operations can play its recorded audit boundaries. Import additional audits to switch between them from Reports.
- **Live** reads the audit named by the local server's `NIGHTSHIFT_AUDIT_FILE`. Restart Vite after changing the path. The HUD polls this endpoint every eight seconds and shows disconnection and stale data explicitly.
- **Demo** uses a fictional session, simulated decisions, and illustrative repair and PR receipts.

```powershell
$env:NIGHTSHIFT_AUDIT_FILE = (Resolve-Path 'C:/path/to/audit.json').Path
npm run dev
```

Run production-like locally with `npm run build` followed by `npm run preview`. The preview reads the model from disk at runtime and listens on http://127.0.0.1:4173. A static host supports fixture mode, local file imports and replay unless it provides equivalent read-only endpoints.

## Browser verification

```powershell
npx playwright install chromium
npm test
```

Use `NIGHTSHIFT_CHROME_CHANNEL=chrome` to test with installed Chrome, `NIGHTSHIFT_TEST_URL` to point at a running build, and `NIGHTSHIFT_EXPECT_ARIA=1` to require the original VRM test. Optionally set `NIGHTSHIFT_TEST_REPLAY_FILE` to a real audit.json. With the application running, `node scripts/screenshots.mjs` captures the studio and nine workflow screens at 1366×768 and 1920×1080 in the local screenshots folder. Set NIGHTSHIFT_TEST_LIVE=1 to check the real endpoint and native English speech when both are configured.

[Design system](DESIGN_SYSTEM.md) · [Integration](FRONTEND_INTEGRATION.md) · [Demo script](DEMO_SCRIPT.md) · [Progress](PROGRESS.md)

## Workspace and release review

Save a repository, branch and prompt in Workspace. Attach files locally and export or reopen a portable NightShift workspace bundle. Bundles contain the attached file contents. Plugin preferences are saved on this device and applied to new session drafts. Pipeline review exports a hosting handoff for an operator with the linked session and attachment names. File contents travel in the separate workspace bundle.

## Windows desktop shell

Build the same frontend, then build the Tauri wrapper with a Windows Rust/MSVC toolchain and WebView2.

```powershell
npm run build
cargo build --locked --manifest-path src-tauri/Cargo.toml
& './src-tauri/target/debug/nightshift-studio.exe'
```

The desktop shell opens a two-column workspace, with the morning grid on the left and the 3D stage on the right. It uses Demo and Replay. The browser harness also accepts a loopback runtime artifact. A desktop build outside the checkout can use `NIGHTSHIFT_ARIA_FILE` or the in-app avatar picker. Windows installer bundling and signing are deferred.

## Start a verified AWS job

On the Mumbai runner, build the repository root and install the frontend and
audit-core dependencies. The worker requires `flock`, Tirion, GitHub CLI,
and SonarScanner. Keep Vite bound to loopback and reach it through an
authenticated Session Manager port-forward to port 5173 (or 4173 for preview).

Before starting Vite on the runner, configure these server environment
variables through your secret store or an interactive shell:

- `NIGHTSHIFT_ENABLE_JOBS=1`
- `GH_TOKEN` and `SONAR_TOKEN`
- `SONAR_HOST_URL=https://sonarcloud.io`
- `SONAR_ORGANIZATION` and `SONAR_PROJECT_KEY`
- Optional `NIGHTSHIFT_JOB_BRANCH`, defaulting to `sachin/shared-fix-plan`

The server allows the team's repository and the configured branch. Open
Studio in Live mode, go to Session setup, select one or more repair plugins,
and start a verified run. The panel polls the saved job status, renders findings
and any PR links, and offers the workflow JSON download. Keep the server
running during the job. If a job is interrupted, retain the run ID and resume
the docs job using the [runner launcher](../deploy/aws/README.md).

Live jobs are off by default. Demo and audit replay remain available without
credentials. The browser never receives service tokens.
