import path from "node:path";
import type { Finding, FixPlan, Plugin, ScopeConfig } from "../../plugins/contract.js";

export function eligible(f: Finding, p: Plugin, scopes: Partial<Record<string, ScopeConfig>>) {
  const config = scopes[f.scope];
  return config?.enabled && config.autoFix && f.fixable && f.scope === p.manifest.id &&
    f.scope !== "secrets" && !p.manifest.reportOnly && p.manifest.requires.every(s => scopes[s]?.enabled) &&
    Number.isFinite(f.confidence) && f.confidence <= 1 && f.confidence >= p.policy.minConfidence &&
    p.policy.autoFixRules.includes(f.rule) && !p.policy.reviewRules.includes(f.rule);
}

export function permitsPlan(f: Finding, plugin: Plugin, plan: FixPlan) {
  const policy = plugin.policy;
  const limit = plan.maxChangedLines ?? policy.maxLinesChanged;
  const forbidden = [...policy.forbiddenPaths, ...(plan.mustNotChange ?? [])];
  return plan.findingId === f.id && plan.risk === "safe" && !!plan.instruction.trim() &&
    Number.isInteger(limit) && limit > 0 && limit <= policy.maxLinesChanged &&
    plan.allowedFiles.length > 0 && plan.allowedFiles.length <= policy.maxFilesChanged &&
    plan.allowedFiles.every(file => {
      if (/[\\:*?\[\]{}\x00-\x1f]/.test(file) || file.split("/").some(s => !s || [".","..",".git"].includes(s.toLowerCase()))) return false;
      if (f.scope !== "dependencies" && /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(file)) return false;
      return !forbidden.some(pattern => path.matchesGlob(file, pattern));
    });
}
