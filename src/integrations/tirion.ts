import { execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile);
export async function runTirion(workspace: string, prompt: string): Promise<unknown> {
  const { stdout } = await run("tirion", [
    "--cd", workspace, "--prompt", prompt, "--format", "result-json",
    "--prompt-permission-mode", "fail-on-ask", "--timeout", "300"
  ], { timeout: 315000, maxBuffer: 10 * 1024 * 1024 });
  return JSON.parse(stdout) as unknown;
}
