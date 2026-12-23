import type { ReactNode } from 'react';
import { ArrowUpRight, CircleCheck, CircleAlert, CircleMinus, GitBranch, Layers3, ScanLine } from 'lucide-react';
import { formatTime, metrics, type Event, type Session } from './model';

export type Open = (id:string)=>void;
export function Tag({state}:{state:string}){
  const tone=['passed','verified','completed','shift complete'].includes(state.toLowerCase())?'good':
    ['failed','critical','high'].includes(state.toLowerCase())?'bad':
    ['partial','blocked','awaiting approval','medium','pending','review'].includes(state.toLowerCase())?'warn':'neutral';
  return <span className={`status ${tone}`}><i/>{state}</span>;
}
export function Mark({state}:{state:string}){
  const Icon=['passed','verified','completed'].includes(state)?CircleCheck:state==='failed'?CircleAlert:CircleMinus;
  return <Icon size={16} className={Icon===CircleCheck?'good':Icon===CircleAlert?'bad':'warn'} aria-hidden="true"/>;
}
export function Panel({title,aside,children,className=''}:{title:string;aside?:ReactNode;children:ReactNode;className?:string}){
  return <section className={`panel ${className}`}><div className="panel-heading"><h2>{title}</h2>{aside}</div>{children}</section>;
}
export function PageTitle({eyebrow,title,description,action}:{eyebrow:string;title:string;description?:string;action?:ReactNode}){
  return <header className="page-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{action}</header>;
}
export function Repo({session}:{session:Session}){
  return <div className="repo-line"><Layers3 size={15}/><b>{session.project}</b>{session.branch&&<span><GitBranch size={13}/>{session.branch}</span>}<span className="run-id">{session.id}</span></div>;
}
export function Stats({session,step}:{session:Session;step?:number}){
  const m=metrics(session);
  const rows=[['Findings',m.findings,1,''],['Verified',m.verified,2,'good'],['Rejected',m.failed,2,'bad'],['Needs review',m.approvals,3,'warn'],['Pull requests',m.prs,2,'']];
  return <dl className="stats">{rows.map(([name,value,beat,tone])=><div key={name} className={`${tone} ${step===beat?'focus-beat':''}`}><dt>{name}</dt><dd>{value??'—'}</dd></div>)}</dl>;
}
export function Timeline({events,open}:{events:Event[];open:Open}){
  return <ol className="timeline">{events.map(e=><li key={e.at+e.title}><time>{formatTime(e.at)}</time><span className="event-icon"><Mark state={e.state}/></span><div><strong>{e.title}</strong><small>{e.detail}</small></div>{e.findingId&&<button className="icon-button" type="button" aria-label={`Inspect ${e.title}`} onClick={()=>open(e.findingId!)}><ArrowUpRight size={16}/></button>}</li>)}</ol>;
}
export function Empty({children}:{children:ReactNode}){
  return <div className="empty"><ScanLine size={22}/><p>{children}</p></div>;
}
