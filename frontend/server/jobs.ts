import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const root = fileURLToPath(new URL('../../', import.meta.url));
const runs = resolve(root, 'runs');
const allowedPlugins = ['docs', 'dependencies', 'performance'];
const repository = 'https://github.com/nevereverkd/vibe_to_production.git';
type Job = { id: string; branch: string; plugins: string[]; status: 'running' | 'completed' | 'failed' | 'interrupted' };

async function readJson(file: string): Promise<unknown> {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

async function requestBody(req: IncomingMessage) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > 4096) throw new Error('Request too large');
  }
  return JSON.parse(body);
}

export function jobsEndpoint(): Plugin {
  let active: string | undefined;
  const branch = process.env.NIGHTSHIFT_JOB_BRANCH ?? 'sachin/shared-fix-plan';
  const enabled = () => process.env.NIGHTSHIFT_ENABLE_JOBS === '1' &&
    ['GH_TOKEN', 'SONAR_TOKEN', 'SONAR_HOST_URL', 'SONAR_ORGANIZATION', 'SONAR_PROJECT_KEY']
      .every(key => Boolean(process.env[key]));

  async function handle(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const path = req.url?.split('?')[0] ?? '';
    if (path !== '/api/nightshift/jobs' && !path.startsWith('/api/nightshift/jobs/')) return next();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    const send = (code: number, value: unknown) => { res.statusCode = code; res.end(JSON.stringify(value)); };
    const host = req.headers.host ?? '';
    if (!/^127\.0\.0\.1:(5173|4173)$/.test(host) ||
        (req.headers.origin && req.headers.origin !== `http://${host}`))
      return send(403, { message: 'Use the local Night Shift interface.' });

    try {
      if (path === '/api/nightshift/jobs' && req.method === 'GET')
        return send(200, { enabled: enabled(), repository, branch, plugins: allowedPlugins });
      if (path === '/api/nightshift/jobs' && req.method === 'POST') {
        if (!enabled()) return send(503, { message: 'The worker is not configured.' });
        if (req.headers['x-nightshift-request'] !== 'studio' ||
            req.headers['content-type'] !== 'application/json')
          return send(403, { message: 'Use the Night Shift run form.' });
        let input;
        try { input = await requestBody(req); }
        catch { return send(400, { message: 'Invalid run request.' }); }
        if (input?.repository !== repository || input?.branch !== branch ||
            !Array.isArray(input.plugins) || !input.plugins.length ||
            input.plugins.length > allowedPlugins.length ||
            input.plugins.some((plugin: unknown) => typeof plugin !== 'string' || !allowedPlugins.includes(plugin)))
          return send(400, { message: 'Select the configured checkout and supported plugins.' });
        if (active) return send(409, { message: 'A run is already active.' });
        active = 'starting';
        try {
          await mkdir(runs, { recursive: true, mode: 0o700 });
          const directory = await mkdtemp(resolve(runs, 'verified-'));
          const job: Job = { id: basename(directory), branch, plugins: [...new Set<string>(input.plugins)], status: 'running' };
          const record = resolve(directory, 'studio-job.json');
          const save = async () => {
            await writeFile(record + '.tmp', JSON.stringify(job), { mode: 0o600 });
            await rename(record + '.tmp', record);
          };
          await save();
          active = job.id;
          const child = spawn('flock', ['-n', resolve(directory, '.worker.lock'), process.execPath,
            'scripts/verified-fixes.mjs', '--trusted-repo', repository, branch, ...job.plugins],
          { cwd: root, env: { ...process.env, NIGHT_SHIFT_RESUME_DIR: job.id }, stdio: 'ignore' });
          const finish = async (status: Job['status']) => {
            job.status = status;
            try { await save(); } finally { active = undefined; }
          };
          child.once('error', () => { void finish('failed').catch(() => {}); });
          child.once('exit', code => { void finish(code === 0 ? 'completed' : 'failed').catch(() => {}); });
          return send(202, job);
        } catch {
          active = undefined;
          throw new Error('Could not start worker');
        }
      }
      const match = /^\/api\/nightshift\/jobs\/(verified-[A-Za-z0-9]+)$/.exec(path);
      if (match && req.method === 'GET') {
        const directory = resolve(runs, match[1]);
        const job = await readJson(resolve(directory, 'studio-job.json')) as Job | null;
        if (!job) return send(404, { message: 'Run not found.' });
        if (job.status === 'running' && active !== job.id) job.status = 'interrupted';
        return send(200, { ...job, report: await readJson(resolve(directory, 'report.json')) });
      }
      return send(404, { message: 'Job endpoint not found.' });
    } catch {
      return send(500, { message: 'The runner could not complete this request.' });
    }
  }

  return {
    name: 'nightshift-verified-jobs',
    configureServer(server) { server.middlewares.use(handle); },
    configurePreviewServer(server) { server.middlewares.use(handle); },
  };
}
