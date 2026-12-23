import { useEffect, useState, type FormEvent } from 'react';
import { saveJson } from './local';
import { Panel } from './ui';

const endpoint = '/api/nightshift/jobs';
type Config = { enabled: boolean; repository: string; branch: string; plugins: string[] };
type Report = {
  scans: { scope: string; findings: { id: string; title: string }[]; errors: string[] }[];
  fixes: { findingId: string; status: string; reason?: string; prUrl?: string; commit?: string;
    checks?: { name: string; status: string }[];
    gate?: { passed: boolean; analysisId: string; status?: string } }[];
};
type Job = { id: string; status: string; report?: Report };

async function get<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'Request failed.');
  return result;
}

export default function VerifiedRun() {
  const [config, setConfig] = useState<Config>();
  const [plugins, setPlugins] = useState(['docs']);
  const [id, setId] = useState(() => sessionStorage.getItem('nightshift-verified-run') ?? '');
  const [job, setJob] = useState<Job>();
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  useEffect(() => {
    let active = true;
    void get<Config>(endpoint).then(data => { if (active) setConfig(data); })
      .catch(() => { if (active) setError('The workflow endpoint is unavailable.'); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!id) return;
    let active = true;
    let timer: number | undefined;
    async function poll() {
      try {
        const next = await get<Job>(`${endpoint}/${encodeURIComponent(id)}`);
        if (!active) return;
        setJob(next);
        if (next.status === 'running') timer = window.setTimeout(poll, 2500);
      } catch {
        if (active) setError('Could not read this run. Reload to reconnect.');
      }
    }
    void poll();
    return () => { active = false; window.clearTimeout(timer); };
  }, [id]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!config?.enabled || !plugins.length) return;
    setStarting(true);
    setError('');
    try {
      const data = await get<Job>(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Nightshift-Request': 'studio' },
        body: JSON.stringify({ repository: config.repository, branch: config.branch, plugins }),
      });
      sessionStorage.setItem('nightshift-verified-run', data.id);
      setJob(data);
      setId(data.id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start the run.'); }
    finally { setStarting(false); }
  }
  return <Panel title="Run verified fixes">
    <div className="panel-body">
      <form onSubmit={submit}>
        {config && <p>{config.repository.replace('https://github.com/', '').replace(/\.git$/, '')} · {config.branch}</p>}
        {config && !config.enabled && <p role="status">Configure the runner to enable live jobs.</p>}
        <div className="checkbox-grid">
          {config?.plugins.map(plugin => <label key={plugin}>
            <input type="checkbox" checked={plugins.includes(plugin)}
              onChange={e => setPlugins(e.target.checked ? [...plugins, plugin] : plugins.filter(p => p !== plugin))}/>
            {plugin[0].toUpperCase() + plugin.slice(1)}
          </label>)}
        </div>
        <button className="primary" type="submit" disabled={!config?.enabled || !plugins.length || starting || job?.status === 'running'}>
          {starting ? 'Starting…' : 'Start verified run'}
        </button>
      </form>
      {error && <p role="alert" className="bad">{error}</p>}
      {job && <p role="status">{job.id} · {job.status}</p>}
      {job?.report && <>
        {job.report.scans.map(scan => <div key={scan.scope}>
          <h3>{scan.scope} · {scan.findings.length} findings</h3>
          {scan.errors.map(error => <p key={error} className="bad">{error}</p>)}
          {scan.findings.map(finding => <p key={finding.id}>{finding.title}</p>)}
        </div>)}
        {job.report.fixes.map(fix => <div key={fix.findingId}>
          <p>{fix.findingId} · {fix.status.replaceAll('_', ' ')}</p>
          {fix.commit && <p>Candidate commit <code>{fix.commit.slice(0, 12)}</code></p>}
          {fix.reason && <p>{fix.reason}</p>}
          {fix.checks?.length ? <ul aria-label="Verification checks">
            {fix.checks.map(check => <li key={check.name}>
              {check.name === 'sonarqube' ? 'SonarQube' : check.name} · {check.status}
            </li>)}
          </ul> : null}
          {fix.gate && <p>SonarQube {fix.gate.passed ? 'passed' :
            fix.gate.status === 'NONE' || fix.gate.status === 'UNKNOWN' ? 'returned no verdict' : 'failed'} · {fix.gate.analysisId}</p>}
          {fix.prUrl?.startsWith('https://github.com/') && <a href={fix.prUrl} target="_blank" rel="noreferrer">View pull request</a>}
        </div>)}
        <button className="secondary" onClick={() => saveJson(`${job.id}.json`, job.report)}>Download JSON report</button>
      </>}
    </div>
  </Panel>;
}
