import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { basename } from "node:path";
import { readState, saveState, reconcilePublication, runCheckpointed } from "./omega-publication.mjs";
import { fixFinding } from "../dist/agents/fixer/fixer.js";
import { analyzeCommit } from "../dist/integrations/sonar.js";
import { plugins } from "../audit-core/src/audit/registry.ts";
import { probeProject } from "../audit-core/src/plugins/project-probe.ts";

const exec = promisify(execFile);
const [flag, repository, base, ...selected] = process.argv.slice(2);
const scopesAllowed = new Set(["docs", "dependencies", "performance"]);
const repoMatch = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(repository ?? "");
if (flag !== "--trusted-repo" || !repoMatch || !base || base.startsWith("-") ||
    !selected.length || selected.some(scope => !scopesAllowed.has(scope))) {
  console.error("Usage: node scripts/verified-fixes.mjs --trusted-repo <GitHub HTTPS URL> <base branch> <docs|dependencies|performance> [...]");
  process.exit(2);
}

const { SONAR_HOST_URL: host, SONAR_TOKEN: token, SONAR_ORGANIZATION: organization,
  SONAR_PROJECT_KEY: projectKey, GH_TOKEN: githubToken } = process.env;
if (!host || !token || !organization || !projectKey || !githubToken ||
    new URL(host).origin !== "https://sonarcloud.io" || host !== "https://sonarcloud.io") {
  throw new Error("Configure SonarQube Cloud and a repository-scoped GH_TOKEN before running.");
}
for (const name of ["SONAR_TOKEN", "GH_TOKEN", "GITHUB_TOKEN"]) delete process.env[name];

const runs = resolve("runs");
await mkdir(runs, { recursive: true, mode: 0o700 });
const workDir = process.env.NIGHT_SHIFT_RESUME_DIR
  ? resolve(runs, process.env.NIGHT_SHIFT_RESUME_DIR)
  : await mkdtemp(resolve(runs, "verified-"));
if (resolve(workDir, "..") !== runs || !/^verified-[A-Za-z0-9]+$/.test(basename(workDir)))
  throw new Error("Invalid run directory.");
const runId = basename(workDir);
console.log("Run ID: " + runId);
const repo = resolve(workDir, "repo");
const reportPath = resolve(workDir, "report.json");
const report = { repository, base, commit: null, scans: [], fixes: [] };
const save = () => saveState(reportPath, report);
const ghEnv = { ...process.env, GH_TOKEN: githubToken, GIT_TERMINAL_PROMPT: "0" };
const ghGit = ["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential"];

async function command(exe, args, options = {}) {
  return exec(exe, args, { timeout: 120000, maxBuffer: 8 * 1024 * 1024, ...options });
}
async function run(cmd) {
  try {
    const { stdout, stderr } = await command(cmd.exe, cmd.args, {
      cwd: cmd.cwd ?? repo, timeout: cmd.timeoutMs ?? 60000
    });
    return { code: 0, stdout, stderr, timedOut: false };
  } catch (error) {
    return { code: Number.isInteger(error.code) ? error.code : 1,
      stdout: error.stdout ?? "", stderr: error.stderr ?? "", timedOut: Boolean(error.killed) };
  }
}

const input = { job: { repository, base, selected, projectKey, organization } };
const frozen = resolve(workDir, "input.json");
const priorInput = await readState(frozen);
if (priorInput && JSON.stringify(priorInput) !== JSON.stringify(input))
  throw new Error("Resume inputs must match the original run.");
if (!priorInput) await saveState(frozen, input);
const workflowResult = await runCheckpointed(workDir, input, execute);
if (workflowResult.status !== "succeeded") {
  console.error("Omega did not complete. Resume run " + runId);
  process.exitCode = 1;
} else {
  console.log(reportPath);
  if (workflowResult.output?.failed) process.exitCode = 1;
}

async function execute() {
  await command("git", ["check-ref-format", "--branch", base]);
  const previous = await readState(reportPath);
  report.scans = [...(previous?.scans ?? [])];
  report.fixes = [...(previous?.fixes ?? [])];
  const git = async (cwd, ...args) => (await command("git", args, { cwd })).stdout.trim();
  const checkoutPath = resolve(workDir, "checkout.json");
  const checkout = await readState(checkoutPath);
  if (!checkout) {
    await command("git", [...ghGit, "clone", "--branch", base, "--single-branch", "--", repository, repo], { env: ghEnv });
    await saveState(checkoutPath, { commit: await git(repo, "rev-parse", "HEAD") });
  }
  report.commit = await git(repo, "rev-parse", "HEAD");
  if (report.commit !== (await readState(checkoutPath)).commit)
    throw new Error("Original checkout has changed.");
  await git(repo, "config", "user.name", "Night Shift");
  await git(repo, "config", "user.email", "night-shift@users.noreply.github.com");
  const project = await probeProject(repo);
  const scopes = Object.fromEntries(selected.map(scope => [scope, { enabled: true, autoFix: true }]));
  if (project.hasTests && project.testCommand) scopes.tests = { enabled: true, autoFix: false };
  const context = { repo, workDir, runId, project, options: {}, run, signal: new AbortController().signal, log() {} };

  let nextFix = 0;
  for (const [scanIndex, scope] of [...new Set(selected)].entries()) {
    const plugin = plugins.find(p => p.manifest.id === scope);
    const scan = previous?.scans.find(item => item.scope === scope) ?? { scope, findings: [], errors: [] };
    if (!previous?.scans.some(item => item.scope === scope)) {
      try { scan.findings = await plugin.detect(context); }
      catch { scan.errors.push("Plugin scan failed. No fixes attempted for this scope."); }
    }
    report.scans[scanIndex] = scan;
    await save();
    for (const finding of scan.findings) {
      const index = nextFix++;
      const branch = "night-shift/" + runId + "-" + index;
      const worktree = resolve(workDir, "fix-" + index);
      const intentPath = resolve(workDir, "publish-" + index + ".json");
      const priorIntent = await readState(intentPath);
      if (priorIntent) {
        if (priorIntent.branch !== branch || priorIntent.base !== base || priorIntent.findingId !== finding.id)
          throw new Error("Publication intent mismatch.");
        const prUrl = await reconcilePublication(priorIntent, remote(worktree));
        report.fixes[index] = { findingId: finding.id, status: "pr_opened", prUrl, gate: priorIntent.gate,
          commit: priorIntent.commit, checks: priorIntent.checks };
        await save();
        continue;
      }
      const priorResult = previous?.fixes[index];
      if (priorResult?.findingId === finding.id) {
        report.fixes[index] = priorResult;
        await save();
        continue;
      }
      let gate;
      let installed = false;
      const fixContext = {
        ...context,
        async run(cmd) {
          if (!installed && cmd.cwd === worktree && project.installCommand) {
            const install = await run({ ...project.installCommand, cwd: worktree });
            if (install.code !== 0 || install.timedOut) return install;
            installed = true;
          }
          return run(cmd);
        }
      };
      const result = await fixFinding(finding, {
        repo, worktree, branch, context: fixContext, scopes, approved: true,
        async verifyCommit(workspace, commit) {
          gate = await analyzeCommit(workspace, commit, { host, token, organization, projectKey });
          return gate;
        },
        async publish(workspace, candidate, commit, checks) {
          const intent = { branch: candidate, base, commit, gate, checks, testsPassed: true,
            findingId: finding.id, title: "Night Shift: fix " + finding.rule };
          await saveState(intentPath, intent);
          return reconcilePublication(intent, remote(workspace));
        }
      });
      report.fixes[index] = { ...result, gate };
      await save();
    }
  }
  return { failed: report.scans.some(scan => scan.errors.length) ||
    report.fixes.some(fix => fix.status === "failed") };
}

function remote(workspace) {
  return {
    async find(intent) {
      const { stdout } = await command("gh", ["pr", "list", "--repo", repoMatch[1], "--state", "all",
        "--head", intent.branch, "--base", intent.base, "--json", "url,headRefName,baseRefName,headRefOid,isCrossRepository"],
      { cwd: workspace, env: ghEnv });
      const matches = JSON.parse(stdout).filter(pr => !pr.isCrossRepository);
      if (matches.length > 1) throw new Error("Multiple matching PRs.");
      const pr = matches[0];
      return pr && { url: pr.url, head: pr.headRefName, base: pr.baseRefName, sha: pr.headRefOid };
    },
    async ensureBranch(intent) {
      const ref = "refs/heads/" + intent.branch;
      const { stdout } = await command("git", [...ghGit, "ls-remote", "--heads", "origin", ref],
        { cwd: workspace, env: ghEnv });
      const remoteSha = stdout.trim().split(/\s/)[0];
      if (remoteSha && remoteSha !== intent.commit) throw new Error("Remote branch differs from verified commit.");
      if (!remoteSha) await command("git", [...ghGit, "push", "--force-with-lease=" + ref + ":",
        "origin", intent.commit + ":" + ref], { cwd: workspace, env: ghEnv });
    },
    async create(intent) {
      const body = [
        "Finding: " + intent.findingId, "Verified commit: " + intent.commit,
        "Build, tests and plugin verification passed.",
        "SonarQube quality gate passed. Analysis ID: " + intent.gate.analysisId
      ].join("\n");
      const { stdout } = await command("gh", ["pr", "create", "--repo", repoMatch[1], "--base", intent.base,
        "--head", intent.branch, "--title", intent.title, "--body", body], { cwd: workspace, env: ghEnv });
      return stdout.trim();
    }
  };
}
