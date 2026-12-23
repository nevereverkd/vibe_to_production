import { resolve } from "node:path";
import { analyzeCommit } from "/srv/night-shift/repo/dist/integrations/sonar.js";

const [workspace, commit, sources = "src"] = process.argv.slice(2);
const { SONAR_HOST_URL: host, SONAR_TOKEN: token, SONAR_ORGANIZATION: organization,
  SONAR_PROJECT_KEY: projectKey } = process.env;

if (!workspace || !/^[a-f0-9]{40}$/.test(commit ?? "") || !host || !token || !organization || !projectKey) {
  console.error("Supply <workspace> <full commit SHA> [sources] and configure the four SONAR settings.");
  process.exit(2);
}

try {
  const gate = await analyzeCommit(resolve(workspace), commit, { host, token, organization, projectKey, sources });
  console.log(JSON.stringify({ commit, ...gate }, null, 2));
  if (!gate.passed) process.exitCode = 1;
} catch {
  console.log(JSON.stringify({ commit, passed: false, status: "ANALYSIS_ERROR" }, null, 2));
  process.exitCode = 1;
}
