import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Download, GitBranch, LockKeyhole } from 'lucide-react';
import { scopeNames,scopes,type ScopeId,type Session } from './model';
import { PageTitle, Panel } from './ui';
import { saveJson, type ScopeProfile } from './local';

export default function Setup({session,profile}:{session?:Session;profile?:ScopeProfile}){
 const [project,setProject]=useState(session?.project??'');
 const [branch,setBranch]=useState(session?.branch??'');
 const [enabled,setEnabled]=useState<ScopeId[]>(()=>scopes.filter(s=>!profile||profile[s]));
 const [deadline,setDeadline]=useState('');
 const [review,setReview]=useState(false);
 const [error,setError]=useState('');
 const draft={
  schema:'nightshift.session-draft.v1',repository:project.trim(),branch:branch.trim(),
  deadline:deadline?new Date(deadline).toISOString():null,
  modelProvider:null,approvalPolicy:'human-review',scopes:Object.fromEntries(scopes.map(s=>[s,{enabled:enabled.includes(s),autoFix:false}]))
 };
 function reviewDraft(e:FormEvent){
  e.preventDefault();
  if(!project.trim()||!branch.trim()||!enabled.length){setError('Enter a repository and branch and enable at least one scope.');return;}
  if(deadline&&new Date(deadline).getTime()<=Date.now()){setError('Choose a future deadline or leave it blank.');return;}
  setError('');setReview(true);
 }
 return <>
  <PageTitle eyebrow="Next shift" title={review?'Review session draft':'Session setup'} description="Prepare an audit-only handoff for the next overnight run."/>
  {review?<><Panel title="Configuration preview"><pre className="config-preview" tabIndex={0}>{JSON.stringify(draft,null,2)}</pre></Panel><div className="handover-footer"><button className="secondary" onClick={()=>setReview(false)}><ArrowLeft size={16}/> Edit configuration</button><button className="primary" onClick={()=>saveJson('nightshift-session-draft.json',draft)}><Download size={16}/> Download draft</button></div></>:
  <form onSubmit={reviewDraft}>
   <Panel title="Repository context" aside={<GitBranch size={17}/>}>
    <div className="form-fields"><label>Repository<input required value={project} onChange={e=>setProject(e.target.value)} placeholder="owner / repository"/></label><label>Branch<input required value={branch} onChange={e=>setBranch(e.target.value)} placeholder="main"/></label><label>Requested deadline <small>Optional · local time</small><input type="datetime-local" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label></div>
   </Panel>
   <Panel title="Audit scopes" aside={<span className="micro">{enabled.length} ENABLED</span>}>
    <div className="checkbox-grid">{scopes.map(s=><label key={s}><input type="checkbox" checked={enabled.includes(s)} onChange={e=>setEnabled(e.target.checked?[...enabled,s]:enabled.filter(x=>x!==s))}/>{scopeNames[s]}</label>)}</div>
   </Panel>
   <Panel title="Execution policy" aside={<LockKeyhole size={16}/>}>
    <dl className="info"><div><dt>Automatic repair</dt><dd>Off · audit-only draft</dd></div><div><dt>Approval policy</dt><dd>Human review required</dd></div><div><dt>Model provider & budget</dt><dd>Runtime controls unavailable</dd></div></dl>
   </Panel>
   {error&&<p role="alert" className="bad">{error}</p>}
   <div className="handover-footer"><span>Download drafts for operator review.</span><button className="primary" type="submit">Review configuration <ArrowRight size={16}/></button></div>
  </form>}
 </>;
}
