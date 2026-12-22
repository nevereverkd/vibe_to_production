import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readState, reconcilePublication } from "../scripts/omega-publication.mjs";

const moduleUrl = new URL("../scripts/omega-publication.mjs", import.meta.url).href;
const commit = "a".repeat(40);

test("Omega resumes after PR creation before checkpoint and returns the same PR", async () => {
  const directory = await mkdtemp(join(tmpdir(), "night-shift-pr-recovery-"));
  const script = `
    import { readState, saveState, runCheckpointed, reconcilePublication } from ${JSON.stringify(moduleUrl)};
    import { join } from "node:path";
    const [dir, mode] = process.argv.slice(1);
    const intentPath = join(dir, "intent.json");
    const remotePath = join(dir, "mock-github.json");
    const intent = { commit: "${commit}", branch: "night-shift/test", base: "main", testsPassed: true,
      gate: { passed: true, analysisId: "test-analysis" } };
    const result = await runCheckpointed(dir, { job: { id: "stable" } }, async () => {
      const pending = await readState(intentPath) ?? intent;
      await saveState(intentPath, pending);
      const url = await reconcilePublication(pending, {
        async find() { return (await readState(remotePath))?.pr; },
        async ensureBranch() {},
        async create(value) {
          const current = await readState(remotePath);
          const pr = { head: value.branch, base: value.base, sha: value.commit, url: "https://example.test/pr/1" };
          await saveState(remotePath, { count: (current?.count ?? 0) + 1, pr });
          if (mode === "crash") process.kill(process.pid, "SIGKILL");
          return pr.url;
        }
      });
      return { url };
    });
    console.log(JSON.stringify(result));
  `;
  try {
    const launch = mode => spawnSync(process.execPath, ["--input-type=module", "-e", script, directory, mode],
      { encoding: "utf8", timeout: 15000 });
    const crashed = launch("crash");
    assert.equal(crashed.signal, "SIGKILL", crashed.stderr + crashed.stdout);
    const checkpoint = await readState(join(directory, "omega-checkpoint.json"));
    assert.ok(checkpoint);
    assert.ok(!checkpoint.completedNodeIds.includes("verified"));
    const resumed = launch("resume");
    assert.equal(resumed.status, 0, resumed.stderr);
    const result = JSON.parse(resumed.stdout);
    assert.equal(result.status, "succeeded");
    assert.deepEqual(result.output, { url: "https://example.test/pr/1" });
    const remote = await readState(join(directory, "mock-github.json"));
    assert.equal(remote.count, 1);
    assert.equal(remote.pr.sha, commit);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("failed tests and failed or missing Sonar verdict never reach GitHub", async () => {
  let calls = 0;
  const remote = { find() { calls++; }, ensureBranch() { calls++; }, create() { calls++; } };
  const gate = { passed: true, analysisId: "verified" };
  for (const result of [
    { testsPassed: false, gate }, { testsPassed: true, gate: { passed: false } }, { testsPassed: true }
  ]) await assert.rejects(reconcilePublication({ commit, ...result }, remote), /verified commit/);
  assert.equal(calls, 0);
});
