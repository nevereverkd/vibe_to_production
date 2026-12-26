import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, chmod, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fixFinding, waitForGate } from "../dist/index.js";
const run = promisify(execFile);

test("gate lookup uses the analysis ID from the completed task", async () => {
  const original = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async url => {
    urls.push(String(url));
    return new Response(JSON.stringify(urls.length === 1
      ? { task: { status: "SUCCESS", analysisId: "analysis-123" } }
      : { projectStatus: { status: "ERROR" } }), { status: 200 });
  };
  try {
    const result = await waitForGate({ host: "https://sonarcloud.io", token: "test" }, "task-123");
    assert.equal(result.passed, false);
    assert.match(urls[1], /analysisId=analysis-123/);
  } finally { globalThis.fetch = original; }
});

for (const pass of [true,false]) test("shared docs plan with gate pass="+pass, { skip: process.platform === "win32" }, async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "nightshift-test-"));
  const repo = path.join(dir, "repo");
  const originalPath = process.env.PATH;
  try {
    await mkdir(repo);
    const git = args => run("git", args, { cwd: repo });
    await git(["init", "-b", "main"]);
    await git(["config", "user.name", "Local Test"]);
    await git(["config", "user.email", "test@example.invalid"]);
    await writeFile(path.join(repo, "a.js"), "export const value = 1;\n");
    await git(["add", "a.js"]);
    await git(["commit", "-m", "Fixture"]);
    const worker = path.join(dir, "tirion");
    await writeFile(worker, "#!/bin/sh\nprintf '# Demo\\n' > \"$2/README.md\"\nprintf '{\"outcome\":\"completed\"}'\n");
    await chmod(worker, 0o755);
    process.env.PATH = dir + path.delimiter + originalPath;
    let published = false;
    const {plugins} = await import("../audit-core/src/audit/registry.ts");
    const context = {repo,workDir:dir,runId:"fixture",options:{},signal:new AbortController().signal,
      project:{language:"js",hasTests:true,buildCommand:{exe:process.execPath,args:["--check","a.js"]},testCommand:{exe:process.execPath,args:["a.js"]}},
      run:async cmd=>{await run(cmd.exe,cmd.args,{cwd:cmd.cwd});return {code:0,timedOut:false,stdout:"",stderr:""}},log(){}};
    const [finding] = await plugins.find(p=>p.manifest.id==="docs").detect(context);
    const result = await fixFinding(finding, {
      repo, worktree:path.join(dir,"fix"), branch:"fix/fixture",context,scopes:{docs:{enabled:true,autoFix:true}},
      approved:true,verifyCommit:async()=>({passed:pass,analysisId:"fixture"}),
      publish:async()=>{published=true;return "fixture-pr";}
    });
    assert.equal(result.status,pass?"pr_opened":"failed",result.reason);
    assert.equal(published,pass);
    if (!pass) assert.match(result.reason,/quality gate/);
  } finally {
    process.env.PATH = originalPath;
    await rm(dir, { recursive: true, force: true });
  }
});

test("policy denies forbidden paths, widened limits, review rules and disabled prerequisites",async()=>{
  const {eligible,permitsPlan}=await import("../dist/agents/fixer/policy.js");
  const {plugins}=await import("../audit-core/src/audit/registry.ts");
  const plugin=plugins.find(p=>p.manifest.id==="performance");
  const f={id:"a",scope:"performance",confidence:1,fixable:true,rule:"performance/nested-loop"};
  const scopes={performance:{enabled:true,autoFix:true},tests:{enabled:true}};
  assert.ok(eligible(f,plugin,scopes));
  assert.ok(!eligible(f,plugin,{...scopes,tests:{enabled:false}}));
  assert.ok(!eligible({...f,rule:"performance/duplicate-function"},plugin,scopes));
  const plan={findingId:"a",risk:"safe",allowedFiles:["lib.js"],instruction:"Optimize lookup."};
  for(const override of [{allowedFiles:["lib.test.js"]},{allowedFiles:["../lib.js"]},{allowedFiles:["a","b"]},{maxChangedLines:81},{risk:"review"},{mustNotChange:["lib.*"]}])
    assert.equal(permitsPlan(f,plugin,{...plan,...override}),false);
});
