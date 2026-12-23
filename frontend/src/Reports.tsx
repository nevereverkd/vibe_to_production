import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Download, FileCode2, Search } from 'lucide-react';
import { scopeNames,scopes,severities,type Finding,type Repair,type Session } from './model';
import { saveJson } from './local';
import { Empty, Mark, PageTitle, Panel, Tag, type Open } from './ui';

export type ReportFilter = 'All findings'|'Verified'|'Rejected'|'Needs review'|'Pull requests'|'Build & tests';
const filters:ReportFilter[]=['All findings','Verified','Rejected','Needs review','Pull requests','Build & tests'];
export default function Reports({session,history,onSession,filter,setFilter,scope,setScope,open,decisions,selected,inspection}:{session:Session;history:Session[];onSession:(id:string)=>void;filter:ReportFilter;setFilter:(f:ReportFilter)=>void;scope:string;setScope:(s:string)=>void;open:Open;decisions:Record<string,string>;selected?:string;inspection?:ReactNode}){
 const [search,setSearch]=useState('');
 const [severity,setSeverity]=useState('');
 const detail=useRef<HTMLElement>(null);
 useEffect(()=>{
  if(!selected||!detail.current)return;
  detail.current.focus({preventScroll:true});
  if(!matchMedia('(min-width: 1250px)').matches)detail.current.scrollIntoView({block:'start'});
 },[selected]);
 const repairs=new Map(session.repairs?.map(r=>[r.findingId,r]));
 const rows=session.findings.filter(f=>{
  const repair=repairs.get(f.id);
  const pass=filter==='All findings'||filter==='Verified'&&repair?.state==='verified'||filter==='Rejected'&&repair?.state==='failed'||filter==='Needs review'&&repair?.state==='awaiting approval'||filter==='Pull requests'&&repair?.pr;
  return pass&&(!scope||f.scope===scope)&&(!severity||f.severity===severity)&&[f.title,f.file,f.evidence,f.rule].some(t=>t?.toLowerCase().includes(search.trim().toLowerCase()));
 });
 return <>
  <PageTitle eyebrow="Evidence archive" title="Reports centre" action={<button className="secondary" onClick={()=>saveJson(session.report?'audit.json':'nightshift-demo.json',session.report??{mode:'demo',session})}><Download size={16}/> Export JSON</button>}/>
  <div className="report-session"><label>Session history <select value={session.id} onChange={e=>onSession(e.target.value)}>{history.map(s=><option key={s.id} value={s.id}>{s.project} · {s.finishedAt.slice(0,10)} · {s.id.slice(0,12)}</option>)}</select></label></div>
  <div className="filter-tabs" aria-label="Report category">{filters.map(f=><button aria-pressed={filter===f} key={f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
  <div className={`report-workbench ${inspection?'has-inspection':''}`}>
  <div className="report-results">
  {filter==='Build & tests'?<Panel title="Execution evidence">
    {session.report?.execution.length ? <ul className="receipts">{session.report.execution.map(e=><li key={e.id}><Mark state={e.state}/><div><strong>{e.kind} · {e.id}</strong><p>{e.reason} · {e.durationMs} ms{e.cases===undefined?'':` · ${e.cases} cases`}</p>{e.bundles?.map(b=><small key={b.file}>{b.file} · {b.bytes.toLocaleString()} bytes<br/></small>)}</div><Tag state={e.state}/></li>)}</ul>
      :session.repairs?.some(r=>r.receipts.length)?<div className="report-rows">{session.repairs.filter(r=>r.receipts.length).map(r=><button key={r.findingId} className="report-row" onClick={()=>open(r.findingId)}><strong>{session.findings.find(f=>f.id===r.findingId)?.title}</strong><small>{r.receipts.map(c=>`${c.name} ${c.state}`).join(' · ')}</small><ArrowRight size={16}/></button>)}</div>
      :<Empty>No build or test execution receipts in this artifact.</Empty>}
   </Panel>:<>
   <div className="filters">
    <label className="searchbox"><Search size={17}/><input type="search" aria-label="Search findings" placeholder="Search findings, paths or rules" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <select aria-label="Scope" value={scope} onChange={e=>setScope(e.target.value)}><option value="">All scopes</option>{scopes.map(s=><option key={s} value={s}>{scopeNames[s]}</option>)}</select>
    <select aria-label="Severity" value={severity} onChange={e=>setSeverity(e.target.value)}><option value="">All severities</option>{severities.map(s=><option key={s}>{s}</option>)}</select>
   </div>
   <Panel title={filter} aside={<span className="micro" role="status">{rows.length} RESULTS</span>}>
    {rows.length===0&&<Empty>{session.repairs===undefined&&filter!=='All findings'?'This audit artifact contains scope findings only.':'No findings match these filters.'}</Empty>}
    <div className="report-rows">{rows.map(f=>{
     const r=repairs.get(f.id);
     return <button className="report-row" aria-expanded={selected===f.id} key={f.id} onClick={()=>open(f.id)}><Tag state={f.severity}/><div><strong>{f.title}</strong><small><code>{f.file?f.file+(f.line?`:${f.line}`:''):scopeNames[f.scope]}</code></small></div><span className="row-status">{decisions[f.id]||r?.pr?.label||r?.state||scopeNames[f.scope]}</span><ArrowRight size={15}/></button>;
    })}</div>
   </Panel>
   </>}
   </div>
   {inspection&&<section ref={detail} tabIndex={-1} className="report-inspection" aria-label="Selected finding">{inspection}</section>}
  </div>
 </>;
}

export function Inspection({finding,repair,back,decision,decide}:{finding:Finding;repair?:Repair;back:()=>void;decision?:string;decide?:(decision:string)=>void}){
 return <>
  <button className="link-button back" onClick={back}><ArrowLeft size={15}/> Back to reports</button>
  <PageTitle eyebrow={repair?'Repair inspection':'Finding evidence'} title={finding.title} description={finding.file?finding.file+(finding.line?`:${finding.line}`:''):scopeNames[finding.scope]} action={<Tag state={repair?.state??finding.severity}/>}/>
  {repair?.measurement&&<div className="measurement"><Mark state="verified"/><strong>{repair.measurement}</strong><small>{repair.plugin?.checks[0]?.detail}</small></div>}
  <div className="inspection-columns">
   <Panel title="Original finding" aside={<Tag state={finding.severity}/>}>
    <div className="panel-body"><p>{finding.evidence}</p><dl className="info flush"><div><dt>Rule</dt><dd>{finding.rule}</dd></div><div><dt>Confidence</dt><dd>{Math.round(finding.confidence*100)}%</dd></div><div><dt>Source</dt><dd>{finding.source}</dd></div><div><dt>Fixability hint</dt><dd>{finding.fixable?'Potentially fixable':'Report only'}</dd></div></dl><p>{finding.recommendation}</p></div>
   </Panel>
   {repair&&<Panel title="Repair plan" aside={<Tag state={repair.plan.risk}/>}><div className="panel-body"><p>{repair.plan.instruction}</p><h3>Allowed files</h3>{repair.plan.allowedFiles.map(f=><code key={f} className="allowed"><FileCode2 size={14}/>{f}</code>)}<p className="micro">{repair.plan.maxChangedLines??'POLICY DEFAULT'} CHANGED LINES MAXIMUM</p></div></Panel>}
  </div>
  {repair?.reason&&<div className="review-note"><strong>{repair.state==='failed'?'Publication blocked':'Human review required'}</strong><p>{repair.reason}</p>
   {decide&&<><div className="inline-actions"><button className="primary" onClick={()=>decide('Approved in demo')}>Approve in demo</button><button className="secondary" onClick={()=>decide('Deferred in demo')}>Defer in demo</button></div><p role="status" className="micro">{decision??'Demo decisions are stored for this browser session.'}</p></>}
  </div>}
  {repair?.diff&&<Panel title="Code changes" aside={<span className="micro">UNIFIED DIFF</span>}><pre className="diff" tabIndex={0} aria-label="Before and after code diff">{repair.diff.split('\n').map((line,index)=><span key={index} className={line.startsWith('+')?'added':line.startsWith('-')?'removed':line.startsWith('@@')?'context':''}>{line||' '}</span>)}</pre></Panel>}
  {repair&&<Panel title="Verification receipts" aside={repair.commit&&<code>{repair.commit}</code>}>
   {!repair.receipts.length&&<Empty>No repair has been executed for this decision.</Empty>}
   <ul className="receipts">{[...repair.receipts,...(repair.plugin?.checks??[]).map(c=>({name:`Plugin · ${c.name}`,state:c.passed?'passed':'failed',detail:c.detail}))].map(r=><li key={r.name}><Mark state={r.state}/><div><strong>{r.name}</strong><p>{r.detail}</p></div><Tag state={r.state}/></li>)}</ul>
   {repair.pr&&<div className="panel-body">{repair.pr.url?<a href={repair.pr.url} target="_blank" rel="noreferrer">{repair.pr.label} <ArrowUpRight size={14}/></a>:<span className="micro">{repair.pr.label} · FIXTURE RECORD</span>}</div>}
  </Panel>}
 </>;
}
