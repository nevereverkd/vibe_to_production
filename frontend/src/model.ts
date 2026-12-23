import type { Finding, FixPlan, VerifyResult, ScopeId, Severity } from '../../audit-core/src/plugins/contract';
import type { AuditReport, ScopeReceipt } from '../../audit-core/src/audit/types';

export type { Finding, ScopeId, Severity, ScopeReceipt, AuditReport };
export const scopes: ScopeId[] = ['secrets','security','bugs','build','tests','dependencies','errorHandling','performance','docs'];
export const scopeNames: Record<ScopeId,string> = { secrets:'Secrets', security:'Security', bugs:'Correctness', build:'Build', tests:'Tests', dependencies:'Dependencies', errorHandling:'Error handling', performance:'Performance', docs:'Documentation' };
export const severities: Severity[] = ['critical','high','medium','low'];
export type Mode = 'demo' | 'replay' | 'live';
export type Stage = 'dormant' | 'awakening' | 'idle' | 'listening' | 'thinking' | 'speaking' | 'presenting' | 'concerned' | 'awaiting approval' | 'celebrating verified completion';
export type Receipt = { name: string; state: 'passed'|'failed'|'blocked'|'pending'; detail: string };
export type Event = { at: string; title: string; detail: string; state: string; findingId?: string };
export type Repair = {
  findingId: string; state: 'verified'|'failed'|'awaiting approval'; plan: FixPlan;
  diff?: string; receipts: Receipt[]; plugin?: VerifyResult; commit?: string;
  pr?: { label: string; url?: string }; reason?: string; measurement?: string;
};
export type Session = {
  id: string; project: string; branch?: string; startedAt: string; finishedAt: string;
  status: string; provider?: string; findings: Finding[]; repairs?: Repair[];
  events: Event[]; scopeReceipts?: ScopeReceipt[]; report?: AuditReport;
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isList<T>(value: unknown, predicate: (item: unknown)=>item is T): value is T[] {
  return Array.isArray(value) && value.every(predicate);
}
const isText = (v: unknown): v is string => typeof v === 'string';
function isFinding(v: unknown): v is Finding {
  return record(v) && isText(v.id) && isText(v.title) && isText(v.rule) &&
    scopes.includes(v.scope as ScopeId) && severities.includes(v.severity as Severity) &&
    isText(v.evidence) && isText(v.recommendation) && isText(v.source) &&
    typeof v.fixable === 'boolean' && typeof v.confidence === 'number' &&
    v.confidence >= 0 && v.confidence <= 1 &&
    (v.file === undefined || isText(v.file)) && (v.line === undefined || (Number.isInteger(v.line) && Number(v.line) > 0));
}
function isScope(v: unknown): v is ScopeReceipt {
  return record(v) && scopes.includes(v.scope as ScopeId) &&
    ['completed','partial','blocked','failed','not-applicable'].includes(String(v.status)) &&
    isList(v.findings, isFinding) && isList(v.limitations, isText) && typeof v.durationMs === 'number' &&
    Array.isArray(v.toolCalls) && record(v.coverage) && isList(v.coverage.languages, isText) && isText(v.coverage.method);
}
const isDate = (v: unknown): v is string => isText(v) && Number.isFinite(Date.parse(v));
function isExecution(v: unknown): v is AuditReport['execution'][number] {
  return record(v) && isText(v.id) && ['build','test'].includes(String(v.kind)) &&
    ['passed','failed','blocked'].includes(String(v.state)) && isText(v.reason) &&
    typeof v.durationMs === 'number' &&
    (v.cases === undefined || typeof v.cases === 'number') &&
    (v.bundles === undefined || Array.isArray(v.bundles) && v.bundles.every(b=>record(b) && isText(b.file) && typeof b.bytes === 'number'));
}
export function fromAudit(value: unknown): Session {
  if (!record(value) || value.schema !== 'nightshift.audit.v2' || !isText(value.runId) ||
    !isText(value.project) || !isDate(value.startedAt) || !isDate(value.finishedAt) ||
    Date.parse(value.finishedAt) < Date.parse(value.startedAt) ||
    !isList(value.scopes, isScope) || !isList(value.execution,isExecution) ||
    !record(value.totals) || value.releaseGate !== 'unverified') {
    throw new Error('Expected a valid nightshift.audit.v2 audit.json artifact.');
  }
  const report = value as unknown as AuditReport;
  return {
    id: report.runId, project: report.project, startedAt: report.startedAt, finishedAt: report.finishedAt,
    status: 'Audit recorded', findings: Array.from(new Map(report.scopes.flatMap(s=>s.findings).map(f=>[f.id,f])).values()),
    report, scopeReceipts: report.scopes,
    events: [
      { at: report.startedAt, title:'Audit started', detail:report.project, state:'recorded' },
      { at: report.finishedAt, title:'Audit artifacts written', detail:`${report.scopes.length} scope receipts available`, state:'recorded' },
    ],
  };
}
export function formatTime(at: string) {
  return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'UTC'}).format(new Date(at));
}
export function duration(session: Session) {
  const seconds = Math.floor((Date.parse(session.finishedAt)-Date.parse(session.startedAt))/1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds/60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes/60)}h ${String(minutes%60).padStart(2,'0')}m`;
}
export function metrics(session: Session) {
  const repairs=session.repairs;
  return {
    findings:session.findings.length, attempted:repairs?.filter(r=>r.state!=='awaiting approval').length,
    verified:repairs?.filter(r=>r.state==='verified').length,
    failed:repairs?.filter(r=>r.state==='failed').length,
    approvals:repairs?.filter(r=>r.state==='awaiting approval').length,
    prs:repairs?.filter(r=>r.pr).length,
  };
}
export function briefing(session: Session, mode: Mode) {
  const m=metrics(session);
  return [
    `Good morning${mode==='demo'?', Kush':''}. I have the ${session.project} handover ready. The session ran for ${duration(session)}.`,
    `The audit recorded ${m.findings} findings across ${session.scopeReceipts?.length ?? 0} scopes. The reports contain the evidence for each one.`,
    m.verified === undefined ? 'This artifact has no repair or pull request receipts. The release gate is unverified.' :
      `${m.verified} of ${m.attempted} attempted repairs passed verification. ${m.failed} failed verification. I have ${m.prs} pull request records for review.`,
    m.approvals === undefined ? 'The scope receipts show which checks completed and which were limited. Start there to review coverage.' :
      `${m.approvals} decisions need your attention. Open the review queue to see the affected files and the reason for each hold.`,
  ];
}
