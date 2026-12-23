import { useState } from 'react';
import { ArrowRight, ArrowUpRight, AudioLines, Check, ChevronDown, Clock3, GitPullRequest, Pause, Play, Radar, RotateCcw, ShieldCheck, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { briefing,duration,formatTime,metrics,scopeNames,severities,type Mode,type Session } from './model';
import type { useSpeech } from './speech';
import { Empty, PageTitle, Panel, Repo, Stats, Tag, Timeline, type Open } from './ui';

type Speech=ReturnType<typeof useSpeech>;
export function Briefing({session,mode,voice,command,open}:{session:Session;mode:Mode;voice:Speech;command:()=>void;open:Open}){
 const lines=briefing(session,mode);
 const finished=voice.playback==='ended';
 const highlighted=voice.playback==='idle'||finished?undefined:voice.step;
 const featured=session.repairs?.find(r=>r.state==='verified'&&r.measurement);
 return <>
  <PageTitle eyebrow="Shift handover" title={mode==='demo'?'Good morning, Kush.':'Morning briefing'} description="Here’s what happened on the last shift."/>
  <Repo session={session}/>
  <section className="briefing-block">
   <div className="transcript-head"><span><AudioLines size={16}/> ARIA BRIEFING</span><span>{finished?'COMPLETE':`${String(voice.step+1).padStart(2,'0')} / 04`}</span></div>
   <p className="caption" aria-live="polite">{voice.caption||lines[0]}</p>
   <div className="briefing-controls">
    <button className="icon-button" aria-label="Replay briefing" onClick={()=>voice.play(lines)}><RotateCcw size={16}/></button>
    {voice.playback==='playing'?<button className="icon-button" aria-label="Pause briefing" onClick={voice.pause}><Pause size={16}/></button>:<button className="icon-button" aria-label="Play briefing" onClick={()=>voice.playback==='paused'?voice.resume():voice.play(lines)}><Play size={16}/></button>}
    <button className="icon-button" aria-label={voice.muted?'Unmute briefing':'Mute briefing'} onClick={voice.toggleMute}><span hidden>{voice.muted?'Muted':'Sound on'}</span>{voice.muted?<VolumeX size={17}/>:<Volume2 size={17}/>}</button>
    <div className="cue-track" aria-hidden="true">{lines.map((_,index)=><i key={index} className={finished||index<=voice.step?'on':''}/>)}</div>
    <button className="link-button" onClick={command}>Skip briefing <SkipForward size={14}/></button>
   </div>
   {voice.silent&&!voice.muted&&<div className="speech-note">Local speech unavailable · captions active</div>}
  </section>
  <Stats session={session} step={highlighted}/>
  {featured&&<button className="featured" onClick={()=>open(featured.findingId)}><div className="feature-icon"><ShieldCheck size={23}/></div><div><span className="eyebrow good">Verified repair</span><strong>{featured.measurement}</strong><small>{featured.pr?.label}</small></div><ArrowUpRight size={20}/></button>}
  <div className="handover-footer"><span><Clock3 size={14}/> {duration(session)} · {formatTime(session.startedAt)}–{formatTime(session.finishedAt)} UTC</span><button className="primary" onClick={command}>Open command centre <ArrowRight size={17}/></button></div>
 </>;
}
export function Command({session,open,review,reports}:{session:Session;open:Open;review:()=>void;reports:()=>void}){
 const m=metrics(session);
 return <>
   <PageTitle eyebrow="Repository operations" title="Command centre" description="Shift status, verification and decisions in one place." action={<Tag state={session.status}/>}/>
   <Repo session={session}/><Stats session={session}/>
   <div className="command-columns">
    <Panel title="Execution timeline" aside={<span className="micro">UTC</span>}><Timeline open={open} events={session.events}/></Panel>
    <div className="command-side">
     <Panel title="Findings by severity" aside={<button className="icon-button" aria-label="Open findings" onClick={reports}><ArrowUpRight size={16}/></button>}>
      <div className="severity-bars">{severities.map(level=>{
       const count=session.findings.filter(f=>f.severity===level).length;
       return <div key={level}><span className={level}>{level}</span><i aria-hidden="true"><b className={level} style={{width:`${count/Math.max(1,m.findings)*100}%`}}/></i><strong>{count}</strong></div>;
      })}</div>
     </Panel>
     <Panel title="Shift conditions">
      <dl className="info"><div><dt>Duration</dt><dd>{duration(session)}</dd></div><div><dt>Repair attempts</dt><dd>{m.attempted??'Unavailable'}</dd></div><div><dt>Inference</dt><dd>{session.provider??'Unavailable'}</dd></div><div><dt>Release gate</dt><dd>{session.report?'Unverified':'Per repair'}</dd></div></dl>
     </Panel>
    </div>
   </div>
   {m.approvals!==undefined&&m.approvals>0&&<button className="review-strip" onClick={review}><span><ShieldCheck size={18}/> Review {m.approvals} pending decisions</span><ArrowRight size={17}/></button>}
 </>;
}
export function Operations({session,mode,replayCursor,onReplay}:{session:Session;mode:Mode;replayCursor:number|null;onReplay:()=>void}){
 const [expanded,setExpanded]=useState<string|null>(null);
 const last=session.events.at(replayCursor??-1);
 const nodes=[
  ['Omega','Workflow orchestrator',mode==='demo'?'completed':'Not recorded',Radar],
  ['Audit Core','Scope plugins',replayCursor===0?'queued':session.scopeReceipts?.some(s=>s.status!=='completed')?'partial':'completed',AudioLines],
  ['Tirion','Worktree repair',session.repairs?'completed':'Not recorded',GitPullRequest],
  ['Verification','Build · tests · policy',session.repairs?'completed':'Not recorded',ShieldCheck],
 ];
 return <>
  <PageTitle eyebrow="Execution topology" title="Agent operations" description="Workflow dependencies and the receipts produced by each scope." action={mode==='replay'&&<button className="secondary" onClick={onReplay}><Play size={15}/> Replay events</button>}/>
  <Repo session={session}/>
  {mode==='replay'&&<div className="replay-strip" aria-live="polite">{last?.title} <span>{last&&formatTime(last.at)} UTC</span></div>}
  <div className="topology">{nodes.map(([name,detail,state,Icon])=>{
   const Component=Icon as typeof Radar;
   return <div className="node" key={String(name)}><Component size={22}/><h2>{String(name)}</h2><p>{String(detail)}</p><Tag state={String(state)}/></div>;
  })}</div>
  <Panel title="Audit scope receipts" aside={<span className="micro">{session.scopeReceipts?.length??0} PLUGINS</span>}>
   {!session.scopeReceipts?.length&&<Empty>No scope receipts available.</Empty>}
   <div className="scope-rows">{session.scopeReceipts?.map(receipt=><div key={receipt.scope}>
    <button className="scope-row" aria-expanded={expanded===receipt.scope} onClick={()=>setExpanded(expanded===receipt.scope?null:receipt.scope)}>
     <span>{scopeNames[receipt.scope]}</span><span className="micro">{receipt.findings.length} FINDINGS</span><span className="micro">{receipt.durationMs} MS</span><Tag state={receipt.status}/><ChevronDown size={15}/>
    </button>
    {expanded===receipt.scope&&<div className="scope-detail"><b>{receipt.coverage.method}</b><p>{receipt.coverage.languages.join(', ')}</p>{receipt.limitations.map(l=><p key={l}>{l}</p>)}{receipt.toolCalls.map((call,i)=><p key={call.tool+i}>{call.tool} · {call.status} · {call.durationMs} ms</p>)}</div>}
   </div>)}</div>
  </Panel>
 </>;
}
