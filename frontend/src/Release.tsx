import { useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, Circle, Download, GitPullRequest, LockKeyhole, Workflow } from 'lucide-react';
import { metrics, type Session, type Mode } from './model';
import { PluginCatalog } from './PluginCatalog';
import { Empty, PageTitle, Panel, Tag, type Open } from './ui';
import { saveJson, type ProjectDraft, type ScopeProfile } from './local';

export function Plugins({profile,onChange,setup}:{profile:ScopeProfile;onChange:(p:ScopeProfile)=>void;setup:()=>void}){
 return <>
  <PageTitle eyebrow="Settings" title="Audit plugins" description="Choose which scopes go into your next session draft." action={<button className="secondary" onClick={setup}>Open session setup <ArrowUpRight size={15}/></button>}/>
  <Panel title="Plugin store"><div className="panel-body"><PluginCatalog profile={profile} onChange={onChange}/></div></Panel>
  <Panel title="Repair policy" aside={<LockKeyhole size={16}/>}><div className="panel-body"><p>The draft requests scans. Repairs require a separate runtime policy and review.</p></div></Panel>
 </>;
}

export function Pipeline({session,mode,draft,files,profile,decisions,open,workspace,review,operations}:{session?:Session;mode:Mode;draft:ProjectDraft;files:File[];profile:ScopeProfile;decisions:Record<string,string>;open:Open;workspace:()=>void;review:()=>void;operations:()=>void}){
 const [reviewed,setReviewed]=useState(false);
 const [exported,setExported]=useState(false);
 const [target,setTarget]=useState('');
 const m=session&&metrics(session);
 const changeReady=Boolean(draft.updatedAt&&draft.prompt&&draft.branch&&draft.repo);
 const approved=Object.values(decisions).filter(d=>d==='Approved in demo').length;
 const openReviews=mode==='demo'&&m?.approvals!==undefined?Math.max(0,m.approvals-approved):m?.approvals;
 const releaseReady=changeReady&&reviewed;
 const verification=session?.repairs?.filter(r=>r.state==='verified'||r.state==='failed')??[];
 const failed=verification.filter(r=>r.state==='failed').length;
 const verified=verification.length-failed;
 const stages=[
  {name:'Verify',detail:failed?`${failed} failed · inspect receipts`:verified?`${verified} verified repairs`:'Awaiting verification receipts',done:verified>0&&failed===0},
  {name:'Review',detail:reviewed?'Handoff reviewed':openReviews?`${openReviews} decisions open`:changeReady?'Review before handoff':'Save an update brief first',done:reviewed},
  {name:'Release',detail:exported?'Handoff exported':reviewed?'Ready to export handoff':'Review required before handoff',done:exported},
 ];
 return <>
  <PageTitle eyebrow="Production" title="Release pipeline" description="Review the update brief and verification evidence before handing it off." action={<button className="secondary" onClick={operations}><Workflow size={16}/> Run activity</button>}/>
  <div className="release-steps" aria-label="Release stages">
   {stages.map(({name,detail,done})=><div key={name}><span>{done?<Check size={17}/>:<Circle size={16}/>}</span><strong>{name}</strong><small>{detail}</small></div>)}
  </div>
  <div className="release-grid">
   <Panel title="Update in review" aside={<GitPullRequest size={17}/>}>
    {changeReady?<div className="panel-body"><dl className="info flush"><div><dt>Repository</dt><dd>{draft.repo}</dd></div><div><dt>Branch</dt><dd>{draft.branch}</dd></div><div><dt>Attached files</dt><dd>{files.length}</dd></div></dl><p className="pipeline-prompt">{draft.prompt}</p><button className="secondary" onClick={workspace}>Edit update brief <ArrowRight size={14}/></button></div>:<div className="panel-body"><p>Prepare a prompt, repository, and branch in your workspace.</p><button className="secondary" onClick={workspace}>Open workspace <ArrowRight size={14}/></button></div>}
   </Panel>
   <Panel title="Verification and review" aside={<Tag state={mode==='demo'?'Demo':session?.report?'Unverified':'Unavailable'}/>}>
    {verification.length?<div className="release-receipts">{verification.map(r=><button key={r.findingId} onClick={()=>open(r.findingId)}><span>{r.pr?.label??session?.findings.find(f=>f.id===r.findingId)?.title??r.findingId}</span><Tag state={r.state}/><ArrowUpRight size={15}/></button>)}</div>:<Empty>No repair verification receipts for this session.</Empty>}
    {typeof openReviews==='number'&&<div className="panel-body"><button className="secondary" onClick={review}>{openReviews} decisions open <ArrowRight size={14}/></button></div>}
   </Panel>
  </div>
  <Panel title="Hosting handoff" aside={<LockKeyhole size={17}/>}>
   <div className="panel-body hosting">
    <p>Save a reviewed handoff for the deployment operator. A provider connection and runtime verification are required to publish an update.</p>
    <label>Hosting target <input value={target} maxLength={180} onChange={e=>{setTarget(e.target.value);setReviewed(false);setExported(false);}} placeholder="e.g. Vercel project or internal deployment target"/></label>
    <label className="review-check"><input type="checkbox" checked={reviewed} disabled={!changeReady} onChange={e=>{setReviewed(e.target.checked);setExported(false);}}/> I reviewed the update brief and available evidence</label>
    <button className="primary" disabled={!releaseReady} onClick={()=>{
      saveJson('nightshift-release-handoff.json',{schema:'nightshift.release-handoff.v1',draft,sourceMode:mode,sourceSession:session?.id??null,scopePreferences:profile,hostingTarget:target.trim()||null,attachmentNames:files.map(f=>f.name),reviewedAt:new Date().toISOString(),deploymentStatus:'provider-required'});
      setExported(true);
    }}><Download size={16}/> Export reviewed handoff</button>
    {exported&&<p role="status">Release handoff exported.</p>}
   </div>
  </Panel>
 </>;
}
