import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import type { FixResult, VerificationCheck } from "../../types/findings.js";
import { runTirion } from "../../integrations/tirion.js";
import type { Finding, Plugin, PluginContext, NightShiftConfig } from "../../plugins/contract.js";
import { eligible, permitsPlan } from "./policy.js";
const run = promisify(execFile);
export interface FixOptions {
  repo: string;
  worktree: string;
  branch: string;
  context: PluginContext;
  scopes: NightShiftConfig["scopes"];
  approved: boolean;

  // Must analyze this exact commit and return a verified gate result.
  verifyCommit: (workspace: string, commit: string) => Promise<{ passed: boolean; analysisId: string }>;
  // Explicit integration hook for pushing the branch and opening its PR.
  publish: (workspace: string, branch: string, commit: string, checks: VerificationCheck[]) => Promise<string>;
}
async function git(cwd: string, args: string[]) {
  return (await run("git", args, { cwd, timeout: 60000, maxBuffer: 5 * 1024 * 1024 })).stdout.trim();
}
async function changedFiles(cwd: string) {
  const tracked = (await run("git", ["diff", "--name-only", "--no-renames", "-z", "HEAD"], { cwd })).stdout;
  const untracked = (await run("git", ["ls-files", "--others", "--exclude-standard", "-z"], { cwd })).stdout;
  return [...new Set((tracked + untracked).split("\0").filter(Boolean))];
}
export async function fixFinding(finding: Finding, options: FixOptions): Promise<FixResult> {
  const checks: VerificationCheck[] = [];
  let commit: string | undefined;
  let activeCheck: VerificationCheck["name"] | undefined;
  const result = (status: FixResult["status"], reason?: string): FixResult => ({
    findingId: finding.id, status, reason, commit, checks
  });
  if (!options.approved || !finding.scope) return result("human_review", "A shared finding and approval are required.");
  try {
    const registry = new URL("../../../audit-core/src/audit/registry.ts", import.meta.url);
    const plugins: Plugin[] = (await import(registry.href)).plugins;
    const plugin = plugins.find(p => p.manifest.id === finding.scope);
    const ctx = options.context;
    if (!plugin?.plan || !plugin.verify || !eligible(finding, plugin, options.scopes) ||
        path.resolve(ctx.repo) !== path.resolve(options.repo)) return result("human_review", "Scope policy denies this fix.");
    const plan = await plugin.plan(finding, ctx);
    if (!plan || !permitsPlan(finding, plugin, plan)) return result("human_review", "Scope policy denies the proposed plan.");
    const allowed = new Set(plan.allowedFiles);
    const {buildCommand, testCommand} = ctx.project;
    if (!buildCommand || !testCommand || !ctx.project.hasTests) return result("human_review", "Build and test evidence are required.");
    await git(options.repo, ["check-ref-format", "--branch", options.branch]);
    if (options.branch === "main" || options.branch === "master") return result("human_review", "A separate fix branch is required.");
    await git(options.repo, ["worktree", "add", "-b", options.branch, path.resolve(options.worktree), "HEAD"]);
    const base = await git(options.worktree, ["rev-parse", "HEAD"]);
    await runTirion(path.resolve(options.worktree), [
      plan.instruction,
      "Finding: " + JSON.stringify({ id: finding.id, rule: finding.rule, evidence: finding.evidence, file: finding.file }),
      "Allowed files: " + JSON.stringify(plan.allowedFiles),
      "Preserve behavior. Do not modify authentication, permissions or CI.",
      "Leave changes uncommitted for verification."
    ].join("\n"));
    if (await git(options.worktree, ["rev-parse", "HEAD"]) !== base ||
        await git(options.worktree, ["branch", "--show-current"]) !== options.branch)
      return result("human_review", "Worker changed the branch or committed changes.");
    const files = await changedFiles(options.worktree);
    if (!files.length || files.some(f => !allowed.has(f))) return result("human_review", "Empty diff or changes outside the allowed files. Inspect the worktree.");
    await git(options.worktree, ["--literal-pathspecs", "add", "--", ...files]);
    const stats = (await run("git", ["diff","--cached","--no-renames","--numstat","-z",base], {cwd:options.worktree})).stdout;
    let lines = 0;
    for (const row of stats.split("\0").filter(Boolean)) {
      const [added, removed, name] = row.split("\t");
      if (!allowed.has(name) || !/^\d+$/.test(added) || !/^\d+$/.test(removed))
        return result("human_review", "Disallowed or binary change.");
      lines += Number(added) + Number(removed);
    }
    if (lines > (plan.maxChangedLines ?? plugin.policy.maxLinesChanged))
      return result("human_review", "Changed lines exceed policy.");
    const summary = await git(options.worktree, ["diff","--cached","--summary",base]);
    if (/mode change|create mode (?!100644)|delete mode/.test(summary))
      return result("human_review", "Deleted file or unsupported mode change.");
    const patch = await git(options.worktree, ["diff","--cached","--no-ext-diff","--unified=0",base]);
    if (/^\+(?!\+\+).*?(NOSONAR|eslint-disable|ts-nocheck|ts-ignore)/im.test(patch) ||
        files.some(f => /(^|\/)(__tests__|tests?|spec)(\/|$)|\.(test|spec)\./i.test(f)))
      return result("human_review", "Change affects tests or suppresses checks.");
    const tree = await git(options.worktree, ["write-tree"]);
    await git(options.worktree, ["commit", "-m", "Fix finding " + finding.id]);
    commit = await git(options.worktree, ["rev-parse", "HEAD"]);
    const committed = (await run("git", ["diff", "--name-only", "--no-renames", "-z", base, commit], { cwd: options.worktree })).stdout.split("\0").filter(Boolean);
    if (!committed.length || committed.some(f => !allowed.has(f)))
      return result("human_review", "Commit contains changes outside the allowed files.");
    if (await git(options.worktree, ["rev-parse","HEAD^{tree}"]) !== tree ||
        await git(options.worktree, ["rev-parse","HEAD^"]) !== base)
      return result("human_review", "Committed tree differs from reviewed changes.");
    for (const [name, command] of [["build", buildCommand], ["tests", testCommand]] as const) {
      activeCheck = name;
      const cwd = path.resolve(options.worktree, path.relative(ctx.repo,path.resolve(ctx.repo,command.cwd ?? ".")));
      const relative = path.relative(options.worktree,cwd);
      if (relative.startsWith("..") || path.isAbsolute(relative)) return result("failed", "Command outside candidate.");
      const check = await ctx.run({...command,cwd});
      const passed = check.code === 0 && !check.timedOut;
      checks.push({ name, status: passed ? "passed" : "failed" });
      activeCheck = undefined;
      if (!passed) return result("failed", name === "build" ? "Build failed." : "Tests failed.");
    }
    activeCheck = "sonarqube";
    const gate = await options.verifyCommit(options.worktree, commit);
    const gatePassed = gate.passed && Boolean(gate.analysisId);
    checks.push({ name: activeCheck, status: gatePassed ? "passed" : "failed" });
    activeCheck = undefined;
    if (!gatePassed) return result("failed", "Sonar quality gate did not pass for the proposed commit.");
    activeCheck = "plugin";
    const proof = await plugin.verify(finding, ctx, options.worktree);
    const pluginPassed = proof.passed && proof.checks.length > 0 && proof.checks.every(c => c.passed);
    checks.push({ name: activeCheck, status: pluginPassed ? "passed" : "failed" });
    activeCheck = undefined;
    if (!pluginPassed) return result("failed", "Plugin verification failed.");
    if (await git(options.worktree, ["branch","--show-current"]) !== options.branch || await git(options.worktree, ["rev-parse", "HEAD"]) !== commit || (await changedFiles(options.worktree)).length)
      return result("human_review", "Worktree changed during verification.");
    const prUrl = await options.publish(options.worktree, options.branch, commit, checks);
    return { ...result("pr_opened"), prUrl };
  } catch {
    if (activeCheck) {
      checks.push({ name: activeCheck, status: "error" });
      return result("failed", activeCheck === "sonarqube"
        ? "SonarQube did not return a verified gate verdict."
        : "Could not complete " + activeCheck + " verification.");
    }
    return result("failed", "A worker, Git, test, analysis or publishing step failed. Inspect the worktree and local service logs.");
  }
}
