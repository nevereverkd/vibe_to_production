import { ArrowRight, ArrowUpRight, AudioLines, Clock3, GitBranch, GitPullRequest, Workflow } from 'lucide-react';
import { duration, metrics, severities, type Mode, type Session } from './model';
import { PluginCatalog } from './PluginCatalog';
import type { ProjectDraft, ScopeProfile } from './local';
import type { ReportFilter } from './Reports';

type StudioProps = {
 session?: Session;
 mode: Mode;
 project: ProjectDraft;
 decisions: Record<string, string>;
 wake: () => void;
 goCommand: () => void;
 reports: (filter?: ReportFilter) => void;
 openWorkspace: (repository?: string) => void;
 openPipeline: () => void;
 profile: ScopeProfile;
 onProfileChange: (profile:ScopeProfile) => void;
 openPlugins: () => void;
};

export function Studio({session,mode,project,decisions,wake,goCommand,reports,openWorkspace,openPipeline,profile,onProfileChange,openPlugins}:StudioProps){
 const counts=session&&metrics(session);
 const waiting=session?.repairs?.filter(repair=>repair.state==='awaiting approval'&&!decisions[repair.findingId]);
 const nextFinding=severities.map(severity=>session?.findings.find(finding=>
  finding.severity===severity&&waiting?.some(repair=>repair.findingId===finding.id),
 )).find(Boolean);
 const failed=session?.repairs?.filter(repair=>repair.state==='failed').length??0;
 return <div className="studio-bento">
  <section className="bento-card bento-handover">
   <div className="bento-label"><AudioLines size={16}/> Shift summary</div>
   <h1 className="studio-greeting">{mode==='demo'?'Good morning, Kush.':'Morning handover'}</h1>
   {session?<div className="bento-repo-meta"><GitBranch size={15}/><strong>{session.project}</strong>{session.branch&&<code>{session.branch}</code>}</div>:<p>Connect a local audit or open a recording.</p>}
   {session&&<div className="shift-evidence">
    <span><Clock3 size={14}/>{duration(session)}</span>
    <button onClick={()=>reports('All findings')}>{counts?.findings} findings</button>
    {counts?.verified!==undefined&&<button onClick={()=>reports('Verified')}>{counts.verified} verified</button>}
   </div>}
   <div className="bento-handover-actions">
    <button className="bento-link" onClick={wake}>Start morning briefing <ArrowRight size={15}/></button>
    <button className="bento-link" onClick={goCommand}>Open command centre <ArrowUpRight size={14}/></button>
   </div>
  </section>
  <section className="bento-card bento-review">
   <div className="bento-label"><GitPullRequest size={16}/> Needs review</div>
   <h2>{nextFinding?.title??(waiting?'Review queue clear':'Review evidence unavailable')}</h2>
   <p>{waiting?`${waiting.length} waiting`:'Review decisions appear with a supported run.'}</p>
   <button className="bento-link" onClick={()=>reports('Needs review')}>Open review queue <ArrowUpRight size={15}/></button>
  </section>
  <section className="bento-card bento-repository" aria-labelledby="bento-repository-title">
   <div className="bento-label"><GitBranch size={16}/> Workspace</div>
   <h2 id="bento-repository-title">{project.updatedAt?'Resume your update':'Prepare a repository'}</h2>
   <p>{project.updatedAt?'Continue with the saved brief and branch for this repository.':'Start with a repository, then add a brief and choose your checks.'}</p>
   <form className="bento-repo-form" onSubmit={event=>{
    event.preventDefault();
    const repository=new FormData(event.currentTarget).get('repository')?.toString().trim();
    if(repository)openWorkspace(repository);
   }}>
    <label>Repository<input name="repository" required maxLength={180} placeholder="owner/repository or GitHub URL" defaultValue={project.repo}/></label>
    <button className="primary" type="submit" aria-label={project.updatedAt?'Resume workspace':'Continue to project workspace'}>{project.updatedAt?'Resume workspace':'Continue to workspace'} <ArrowRight size={16}/></button>
   </form>
  </section>
  <section className="bento-card bento-release">
   <div className="bento-label"><Workflow size={16}/> Release</div>
   <h2>Production pipeline</h2>
   <p>{failed?`${failed} failed verification ${failed===1?'attempt':'attempts'} in this run.`:waiting?.length?`${waiting.length} review decisions waiting.`:'Review the evidence and prepare a hosting handoff.'}</p>
   <button className="bento-link" onClick={openPipeline}>Open production pipeline <ArrowUpRight size={15}/></button>
  </section>
  <section className="bento-card bento-plugins" aria-labelledby="studio-plugins-title">
   <header><div><h2 id="studio-plugins-title">Plugin store</h2><p>Enable checks for your next session.</p></div><button className="bento-link" onClick={openPlugins}>Manage plugins <ArrowUpRight size={15}/></button></header>
   <PluginCatalog profile={profile} onChange={onProfileChange}/>
  </section>
 </div>;
}
