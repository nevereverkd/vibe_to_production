export type Severity = "critical" | "high" | "medium" | "low";
export type FindingType = "security" | "bug" | "performance";
export interface Finding {
  id: string;
  type: FindingType;
  rule: string;
  title: string;
  file: string;
  line: number;
  severity: Severity;
  confidence: number;
  evidence: string;
  recommendation: string;
}
export interface VerificationCheck {
  name: "build" | "tests" | "sonarqube" | "plugin";
  status: "passed" | "failed" | "error";
}
export interface FixResult {
  findingId: string;
  status: "pr_opened" | "failed" | "human_review";
  commit?: string;
  checks?: VerificationCheck[];
  prUrl?: string;
  reason?: string;
}
