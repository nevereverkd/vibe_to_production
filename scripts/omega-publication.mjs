import { randomUUID } from "node:crypto";
import { open, readFile, rename } from "node:fs/promises";
import { dirname, join } from "node:path";
import { AgentWorkflowRunner, OmegaRuntime, ProviderRegistry, ToolRegistry,
  defineWorkflow, inputStep, outputStep, tool, toolStep } from "@future-agi/omega-core";

export async function readState(file) {
  try { return JSON.parse(await readFile(file, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return undefined; throw error; }
}

export async function saveState(file, value) {
  const temporary = file + "." + randomUUID();
  const output = await open(temporary, "wx", 0o600);
  try {
    await output.writeFile(JSON.stringify(value) + "\n");
    await output.sync();
  } finally { await output.close(); }
  await rename(temporary, file);
  const directory = await open(dirname(file), "r");
  try { await directory.sync(); } finally { await directory.close(); }
}

export async function reconcilePublication(intent, remote) {
  if (!intent.gate?.passed || !intent.gate.analysisId || !intent.testsPassed ||
      !/^[a-f0-9]{40}$/.test(intent.commit)) {
    throw new Error("Publication requires a verified commit and passing tests and gate.");
  }
  const existing = await remote.find(intent);
  if (existing) {
    if (existing.head !== intent.branch || existing.base !== intent.base || existing.sha !== intent.commit)
      throw new Error("Existing PR does not match the verified publication intent.");
    return existing.url;
  }
  await remote.ensureBranch(intent);
  return remote.create(intent);
}

export async function runCheckpointed(directory, input, execute) {
  const path = join(directory, "omega-checkpoint.json");
  const saved = await readState(path);
  if (saved && JSON.stringify(saved.state.input) !== JSON.stringify(input))
    throw new Error("Checkpoint belongs to different inputs.");
  const tools = new ToolRegistry();
  tools.register(tool({
    name: "verified_job", description: "Run or reconcile a verified Night Shift job",
    inputSchema: { job: "object" }, execute: ({ job }) => execute(job)
  }));
  const workflow = defineWorkflow({
    id: "night-shift-verified-job", name: "Night Shift verified job",
    steps: [inputStep(), toolStep("verified", "verified_job", { arguments: { job: "{{input.job}}" } }),
      outputStep("final", { inputFrom: "nodes.verified.content" })]
  }).workflow;
  const runner = new AgentWorkflowRunner({
    runtime: new OmegaRuntime({ tools, providers: new ProviderRegistry() }),
    agents: [],
    onEvent: event => event.kind === "workflow.checkpointed" ? saveState(path, event.checkpoint) : undefined
  });
  return saved
    ? runner.resume(workflow, { input }, { checkpoint: saved })
    : runner.run(workflow, { input });
}
