import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

export function artifactEndpoint(): Plugin {
  const handler=async (req:IncomingMessage, res:ServerResponse, next:()=>void)=>{
    if (req.url?.split('?')[0] !== '/api/nightshift/audit') return next();
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('Cache-Control','no-store');
    const respond=(status:number, message:string)=>{res.statusCode=status; res.end(JSON.stringify({message}));};
    if (req.method!=='GET') {
      res.setHeader('Allow','GET');
      return respond(405,'This artifact endpoint accepts GET.');
    }
    const file=process.env.NIGHTSHIFT_AUDIT_FILE;
    if (!file) return respond(503,'No runtime artifact is configured. Set NIGHTSHIFT_AUDIT_FILE to an audit.json path.');
    try {
      const info=await stat(file);
      if (!info.isFile() || info.size > 16*1024*1024) return respond(422,'The audit artifact must be a file under 16 MiB.');
      const data=await readFile(file,'utf8');
      res.end(JSON.stringify(JSON.parse(data)));
    } catch {
      respond(503,'The configured audit artifact is missing, unreadable or still being written.');
    }
  };
  return {
    name:'nightshift-audit-artifact',
    configureServer(server){server.middlewares.use(handler);},
    configurePreviewServer(server){server.middlewares.use(handler);},
  };
}
