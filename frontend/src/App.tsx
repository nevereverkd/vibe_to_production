import VerifiedRun from "./VerifiedRun";
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { Activity, ArrowRight, AudioLines, Command as CommandIcon, FileSearch, Focus, FolderOpen, GitBranch, House, Maximize, Minimize, Mountain, UserRound, Plug, Radio, Send, Settings2, Upload, Workflow, X } from 'lucide-react';
import { briefing,duration,fromAudit,metrics,type Mode,type Session,type Stage } from './model';
import { demo } from './demo';
import { Briefing,Command,Operations } from './Workspace';
import { Empty, PageTitle, Panel, Tag } from './ui';
import { useSpeech } from './speech';
import type { ReportFilter } from './Reports';
import { Studio } from './Studio';
import { EmotePanel } from './EmotePanel';
import { defaultIdle, loadAriaEmote, type EmotePlayback } from './aria-emotes';
import { readLocal,writeLocal,type ProjectDraft,type ScopeProfile } from './local';
import { avatarIds, avatarModels, type AvatarId } from './avatar-models';
import { scopes } from './model';
const Avatar=lazy(()=>import('./Avatar'));
const Reports=lazy(()=>import('./Reports'));
const Inspection=lazy(()=>import('./Reports').then(m=>({default:m.Inspection})));
const Setup=lazy(()=>import('./Setup'));
const ProjectDesk=lazy(()=>import('./ProjectDesk'));
const Pipeline=lazy(()=>import('./Release').then(m=>({default:m.Pipeline})));
const Plugins=lazy(()=>import('./Release').then(m=>({default:m.Plugins})));

const nav = [
 ['studio','Studio',House],['reports','Reports',FileSearch],['project','Workspace',FolderOpen],
 ['pipeline','Pipeline',Workflow],['plugins','Plugins',Plug],
] as const;
const detailNav = [['briefing','Briefing',AudioLines],['command','Command',CommandIcon],['operations','Operations',Activity],['setup','Setup',Settings2]] as const;
type Route=typeof nav[number][0]|typeof detailNav[number][0]|'inspection';
const desktop=location.hostname==='tauri.localhost'||location.protocol==='tauri:';
const modelOrigin=desktop
 ? location.protocol==='tauri:'?'nightshift-avatar://localhost':'http://nightshift-avatar.localhost'
 : '/api/nightshift';
const avatarPreference='nightshift.avatar.v1';

async function identifyAvatar(file:Blob){
 const candidates=avatarIds.filter(id=>avatarModels[id].size===file.size);
 if(candidates.length){
  const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
  const hash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  const id=candidates.find(id=>avatarModels[id].hash===hash);
  if(id)return id;
 }
 throw new Error('Choose ARIA 2, AvatarSample B, or the original pink-haired ARIA VRM.');
}
const prompts=['What happened overnight?','Explain the editor repair','What needs my approval?'];
const modeNames={demo:'Demo',replay:'Replay',live:'Live'};
const queryMode=()=>{const m=new URLSearchParams(location.search).get('mode');return (!desktop&&m==='live')||m==='replay'?m:'demo';};
function useClock(){
 const [now,setNow]=useState(new Date());
 useEffect(()=>{const id=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(id);},[]);
 return now;
}

export default function App(){
 const [fullscreen,setFullscreen]=useState(()=>Boolean(document.fullscreenElement));
 const [repoEntry,setRepoEntry]=useState('');
 const [reportInspection,setReportInspection]=useState(false);
 const [mode,setMode]=useState<Mode>(queryMode);
 const [route,setRoute]=useState<Route>('studio');
 const dormant=route==='studio';
 const [project,setProject]=useState<ProjectDraft>(()=>readLocal('nightshift.project.v1',{repo:'',branch:'',prompt:''}));
 const [files,setFiles]=useState<File[]>([]);
 const [profile,setProfile]=useState<ScopeProfile>(()=>readLocal('nightshift.plugins.v1',Object.fromEntries(scopes.map(s=>[s,true]))));
 const [live,setLive]=useState<Session>();
 const [replays,setReplays]=useState<Session[]>([]);
 const [replayId,setReplayId]=useState('');
 const [replayCursor,setReplayCursor]=useState<number|null>(null);
 const [connection,setConnection]=useState('Connecting to the local artifact endpoint…');
 const [connected,setConnected]=useState(false);
 const [replayError,setReplayError]=useState('');
 const [reconnect,setReconnect]=useState(0);
 const [filter,setFilter]=useState<ReportFilter>('All findings');
 const [scope,setScope]=useState('');
 const [findingId,setFindingId]=useState('');
 const [decisions,setDecisions]=useState<Record<string,string>>({});
 const [question,setQuestion]=useState('');
 const [answer,setAnswer]=useState('');
 const [awaking,setAwaking]=useState(false);
 const [thought,setThought]=useState(false);
 const [focused,setFocused]=useState(false);
 const [showLink,setShowLink]=useState(false);
 const [model,setModel]=useState<{id:AvatarId;file:Blob}>();
 const [avatarRequest,setAvatarRequest]=useState(()=>{
  const saved=readLocal<AvatarId>(avatarPreference,'aria-2');
  return {id:avatarIds.includes(saved)?saved:avatarIds[0],startup:true};
 });
 const avatarGeneration=useRef(0);
 const [modelUrl,setModelUrl]=useState('');
 const [emote,setEmote]=useState<EmotePlayback|null>(null);
 const [idle,setIdle]=useState<EmotePlayback|null>(null);
 const [checkingModel,setCheckingModel]=useState(true);
 const [camera,setCamera]=useState<'portrait'|'room'>('portrait');
 const [modelError,setModelError]=useState('');
 const [still,setStill]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
 const avatarImport=useRef<HTMLInputElement>(null);
 const main=useRef<HTMLElement>(null);
 const connectionButton=useRef<HTMLButtonElement>(null);
 const replayFile=useRef<HTMLInputElement>(null);
 const wakeTimer=useRef(0);
 const thoughtTimer=useRef(0);
 const voice=useSpeech();
 const now=useClock();
 const session=mode==='demo'?demo:mode==='live'?live:replays.find(s=>s.id===replayId);
 const finding=session?.findings.find(f=>f.id===findingId);
 const repair=session?.repairs?.find(r=>r.findingId===findingId);
 const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit'}).format(now);

 useEffect(()=>{
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const change=()=>setStill(media.matches);
  media.addEventListener('change',change);return()=>media.removeEventListener('change',change);
 },[]);
 useEffect(()=>()=>{clearTimeout(wakeTimer.current);clearTimeout(thoughtTimer.current);},[]);
 useEffect(()=>{
  const sync=()=>setFullscreen(Boolean(document.fullscreenElement));
  document.addEventListener('fullscreenchange',sync);
  return()=>document.removeEventListener('fullscreenchange',sync);
 },[]);
 useEffect(()=>{
  const controller=new AbortController();
  const generation=++avatarGeneration.current;
  const current=()=>!controller.signal.aborted&&generation===avatarGeneration.current;
  const candidates=avatarRequest.startup
   ? [avatarRequest.id,...avatarIds.filter(id=>id!==avatarRequest.id)]
   : [avatarRequest.id];
  setCheckingModel(true);
  setModelError('');
  async function loadAvatar(){
   for(const id of candidates){
    try{
     const response=await fetch(modelOrigin+avatarModels[id].endpoint,{signal:controller.signal});
     if(!response.ok||response.headers.get('Content-Type')!=='model/gltf-binary')continue;
     const file=await response.blob();
     if(await identifyAvatar(file)!==id)continue;
     if(!current())return;
     setModel({id,file});
     setCheckingModel(false);
     if(!avatarRequest.startup)writeLocal(avatarPreference,id);
     return;
    }catch{
     if(!current())return;
    }
   }
   if(current()){
    setCheckingModel(false);
    if(!avatarRequest.startup)setModelError(`${avatarModels[avatarRequest.id].label} is unavailable on this device.`);
   }
  }
  void loadAvatar();
  return()=>controller.abort();
 },[avatarRequest]);
 useEffect(()=>{
  if(!model)return;
  const url=URL.createObjectURL(model.file);
  setModelUrl(url);
  return()=>URL.revokeObjectURL(url);
 },[model]);
 useEffect(()=>{setEmote(null);},[dormant,modelUrl]);
 useEffect(()=>{
  if(still)return;
  let cancelled=false;
  void loadAriaEmote(modelOrigin,defaultIdle).then(clip=>{
   if(!cancelled)setIdle({clip,loop:true,framing:defaultIdle.framing});
  }).catch(()=>{});
  return()=>{cancelled=true;};
 },[still]);
 useEffect(()=>{
   if(mode!=='live')return;
   const controller=new AbortController();
   let timer=0;
   async function poll(){
    try {
     const response=await fetch('/api/nightshift/audit',{signal:controller.signal,cache:'no-store'});
     const data=await response.json();
     if(!response.ok)throw new Error(data.message??'Artifact service unavailable.');
     const next=fromAudit(data);
     if(!controller.signal.aborted){setLive(next);setConnected(true);setConnection('Local artifact connected · read only');}
    }catch(err){
     if(!controller.signal.aborted){
      setConnected(false);setConnection(err instanceof Error?err.message:'Artifact service unavailable.');
     }
    }finally{if(!controller.signal.aborted)timer=window.setTimeout(poll,8000);}
   }
   poll();
   return()=>{controller.abort();clearTimeout(timer);};
 },[mode,reconnect]);
 useEffect(()=>{
  if(mode!=='replay'||replayCursor===null||replayCursor>=(session?.events.length??0)-1)return;
  const id=setTimeout(()=>setReplayCursor(replayCursor+1),1600);return()=>clearTimeout(id);
 },[mode,replayCursor,session]);
 useEffect(()=>{
  if(route==='inspection'&&reportInspection)return;
  if(!dormant)main.current?.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
 },[dormant,route,findingId,reportInspection]);

 function go(next:Route){
  if(route==='briefing'&&next!=='briefing'){voice.stop();clearTimeout(wakeTimer.current);setAwaking(false);}
  setRoute(next);
 }
 function changeProfile(next:ScopeProfile){writeLocal('nightshift.plugins.v1',next);setProfile(next);}
 function inspect(id:string,inline=false){setReportInspection(inline);setFindingId(id);go('inspection');}
 function reports(nextFilter:ReportFilter='All findings',nextScope=''){setFilter(nextFilter);setScope(nextScope);go('reports');}
 function wake(skip=false){
  setRoute(skip?'command':'briefing');
  if(!session || skip)return;
  setAwaking(true);
  wakeTimer.current=window.setTimeout(()=>setAwaking(false),still?0:760);
  voice.play(briefing(session,mode));
 }
 function changeMode(next:Mode){
  if(next===mode)return;
  voice.stop();setMode(next);setAnswer('');setReplayCursor(null);setFindingId('');setFilter('All findings');setScope('');
  if(!dormant)setRoute('command');
  setConnection('Connecting to the local artifact endpoint…');setConnected(false);
  const url=new URL(location.href);
  if(next==='demo')url.searchParams.delete('mode');else url.searchParams.set('mode',next);
  history.replaceState(null,'',url);
 }
 async function importReplay(file?:File){
  if(!file)return;
  try{
   if(file.size>16*1024*1024)throw new Error('Select an audit artifact under 16 MiB.');
   const loaded=fromAudit(JSON.parse(await file.text()));
   setReplays(prior=>[loaded,...prior.filter(s=>s.id!==loaded.id)]);
   setReplayId(loaded.id);setReplayError('');setReplayCursor(null);
   voice.stop();setRoute('operations');setShowLink(false);
  }catch(err){setReplayError(err instanceof Error?err.message:'Could not open the audit artifact.');}
 }
 async function importModel(file?:File){
  if(!file)return;
  const generation=++avatarGeneration.current;
  setCheckingModel(true);
  setModelError('');
  try {
   const id=await identifyAvatar(file);
   if(generation!==avatarGeneration.current)return;
   setModel({id,file});
   writeLocal(avatarPreference,id);
   setShowLink(false);
  }catch(err){
   if(generation===avatarGeneration.current)setModelError(err instanceof Error?err.message:'Unable to read the ARIA model.');
  }finally{
   if(generation===avatarGeneration.current)setCheckingModel(false);
  }
 }
 function ask(raw=question){
  const text=raw.trim().toLowerCase();
  if(!text || !session)return;
  setQuestion('');setFocused(false);setThought(true);
  clearTimeout(thoughtTimer.current);
  thoughtTimer.current=window.setTimeout(()=>{
   setThought(false);
   const repairs=session.repairs??[];
   const failed=repairs.find(r=>r.state==='failed');
   const verified=repairs.find(r=>r.state==='verified'&&r.measurement);
   const m=metrics(session);
   const specific=session.findings.find(f=>text.includes(f.title.toLowerCase())||text.includes(f.id));
   if(/security|retention/.test(text)&&!text.includes('why')){
    reports('All findings','security');setAnswer(`I opened the security scope. It contains ${session.findings.filter(f=>f.scope==='security').length} findings with supporting evidence.`);
   } else if(/approv|prioriti|attention|decision/.test(text)){
    reports('Needs review');setAnswer(m.approvals===undefined?'The audit artifact has no approval receipts. The scope findings are available in Reports.':`${m.approvals} review decisions are on file. Open each item to see the reason and allowed files.`);
   } else if(/pull request|\bprs?\b/.test(text)){
    reports('Pull requests');setAnswer(m.prs===undefined?'This artifact contains no pull request receipts.':`${m.prs} pull request records are in the demo. Open either repair to see the commit and gate outcomes.`);
   } else if(specific){
    inspect(specific.id);setAnswer(specific.evidence);
   } else if(/fail|reject|timeout/.test(text)){
    if(failed){inspect(failed.findingId);setAnswer(failed.reason??'Open Verification receipts to see the recorded failure.');}
    else {reports('Rejected');setAnswer('No failed repair receipt is available in this session.');}
   } else if(/editor|perform|bundle/.test(text)){
    if(verified){inspect(verified.findingId);setAnswer(`The editor now loads on demand. ${verified.plugin?.checks[0]?.detail??''} The build, test and SonarQube receipts are open.`);}
    else {reports('All findings','performance');setAnswer('I opened the recorded performance findings. This artifact contains no verified repair measurements.');}
   } else if(/overnight|summary|happened|accomplish|brief/.test(text)){
    go('briefing');setAnswer(briefing(session,mode).slice(0,3).join(' '));
   } else {
    setAnswer('Ask about the shift summary, a finding title, a failed repair, security findings, performance, approvals or pull requests.');
   }
  },still?0:230);
 }
 function submit(e:FormEvent){e.preventDefault();ask();}
 let state:Stage='idle';
 if(dormant) state='idle';
 else if(awaking) state='awakening';
 else if(voice.speaking) state='speaking';
 else if(thought) state='thinking';
 else if(focused) state='listening';
 else if(repair?.state==='awaiting approval'&&route==='inspection') state='awaiting approval';
 else if(repair?.state==='failed'&&route==='inspection') state='concerned';
 else if(repair?.state==='verified'&&route==='inspection') state='celebrating verified completion';
 else if(route==='briefing'||route==='reports') state='presenting';

 return <div className={`app ${dormant?'dormant':''}`} data-character-state={state}>
  <a className="skip-link" href="#workspace">Skip to workspace</a>
  <aside className="nav-rail" aria-label="App navigation">
   <div className="rail-brand">
    <button className="rail-icon" onClick={()=>go('studio')} aria-label="NightShift home" data-label="NightShift home"><img src="/favicon.svg" alt="" width="36" height="36"/></button>
   </div>
   <nav className="rail-links" aria-label="Workspace">{nav.map(([id,label,Icon])=><button className="rail-icon" key={id} aria-label={label} data-label={label} aria-current={id===route||id==='reports'&&route==='inspection'?'page':undefined} onClick={()=>id==='reports'?reports():go(id)}><Icon size={26} aria-hidden="true"/></button>)}</nav>
  </aside>
  <header className="app-toolbar">
   <div className="toolbar-title"><span aria-hidden="true"/>ARIA</div>
   <div className="toolbar-actions">
    <time>{clock}</time>
    <button className="toolbar-button" ref={connectionButton} aria-label={modeNames[mode]} title="Source and avatar settings" aria-expanded={showLink} onClick={()=>setShowLink(!showLink)}><Settings2 size={17}/><span>{modeNames[mode]}</span></button>
    {!desktop&&document.fullscreenEnabled&&<button className="toolbar-button" aria-label={fullscreen?'Exit full screen':'Full screen'} title={fullscreen?'Exit full screen':'Full screen'} onClick={()=>{
     void (fullscreen?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{});
    }}>{fullscreen?<Minimize size={17}/>:<Maximize size={17}/>}</button>}
   </div>
  </header>
  {showLink&&<section className="connection-panel" aria-label="Data and avatar settings" onKeyDown={e=>{if(e.key==='Escape'){setShowLink(false);connectionButton.current?.focus();}}}>
   <div className="panel-heading"><h2>Source settings</h2><button className="icon-button" aria-label="Close source settings" onClick={()=>{setShowLink(false);connectionButton.current?.focus();}}><X size={16}/></button></div>
   <div className="panel-body"><label>Operating mode<select value={mode} onChange={e=>changeMode(e.target.value as Mode)}><option value="demo">Demo · deterministic fixtures</option><option value="replay">Replay · recorded audit</option><option value="live" disabled={desktop}>Live · {desktop?'requires a runtime connection':'local audit artifact'}</option></select></label>
    {mode==='live'&&<p role="status">{connection}</p>}
    {mode==='replay'&&<button className="secondary" onClick={()=>replayFile.current?.click()}><Upload size={16}/> Import audit.json</button>}
    {replayError&&mode==='replay'&&<p className="bad" role="alert">{replayError}</p>}
    <button className="secondary" onClick={()=>avatarImport.current?.click()}><Upload size={16}/> Open local avatar VRM</button>
    {modelError&&<p className="bad" role="alert">{modelError}</p>}
   </div>
  </section>}
  <input ref={avatarImport} type="file" accept=".vrm" aria-label="Local ARIA VRM" hidden onChange={e=>{void importModel(e.target.files?.[0]);e.currentTarget.value='';}}/>
  <input ref={replayFile} type="file" accept=".json,application/json" aria-label="Audit recording" hidden onChange={e=>{void importReplay(e.target.files?.[0]);e.currentTarget.value='';}}/>
  <div className={`workspace ${dormant?'studio-layout':route==='reports'||route==='inspection'&&reportInspection?'reports-layout':''}`}>
   <main id="workspace" tabIndex={-1} ref={main} className="content">
   {dormant?<Studio session={session} mode={mode} project={project} decisions={mode==='demo'?decisions:{}}
    wake={()=>wake()} goCommand={()=>wake(true)} reports={reports}
    openWorkspace={repository=>{setRepoEntry(repository??'');go('project');}} openPipeline={()=>go('pipeline')} profile={profile} onProfileChange={changeProfile} openPlugins={()=>go('plugins')}/>:<>
    <nav className="detail-nav" aria-label="Session tools">{detailNav.map(([id,name,Icon])=><button key={id} aria-current={route===id?'page':undefined} onClick={()=>go(id)}><Icon size={14}/>{name}</button>)}</nav>
    {mode==='live'&&!connected&&live&&<div className="review-note" role="status">Connection interrupted. Showing the last received artifact.</div>}
    <Suspense fallback={<Empty>Loading workspace…</Empty>}>
     {route==='project'?<ProjectDesk draft={repoEntry?{...project,repo:repoEntry,branch:project.branch||session?.branch||'main'}:project.updatedAt?project:{repo:session?.project??'',branch:session?.branch??'',prompt:''}} files={files} onFiles={setFiles} onSave={draft=>{if(!writeLocal('nightshift.project.v1',draft))return false;setProject(draft);setRepoEntry('');return true;}} toPipeline={()=>go('pipeline')}/>:
     route==='pipeline'?<Pipeline session={session} mode={mode} draft={project} files={files} profile={profile} decisions={decisions} open={inspect} workspace={()=>go('project')} review={()=>reports('Needs review')} operations={()=>go('operations')}/>:
     route==='plugins'?<Plugins profile={profile} onChange={changeProfile} setup={()=>go('setup')}/>:
     route==='setup'?<>{mode==='live'&&<VerifiedRun/>}<Setup key={session?.id??mode} session={session} profile={profile}/></>:!session?<><PageTitle eyebrow={modeNames[mode]} title={mode==='live'?'Runtime connection':'Recorded sessions'}/><Panel title={mode==='live'?'Artifact endpoint':'Import audit artifact'}><div className="panel-body"><p role="status">{mode==='live'?connection:'Open a nightshift.audit.v2 audit.json to replay its recorded evidence.'}</p>{replayError&&mode==='replay'&&<p role="alert" className="bad">{replayError}</p>}<button className="secondary" onClick={()=>mode==='live'?setReconnect(reconnect+1):replayFile.current?.click()}>{mode==='live'?'Retry connection':'Open audit.json'}</button></div></Panel></>:
     route==='briefing'?<Briefing session={session} mode={mode} voice={voice} command={()=>go('command')} open={inspect}/>:
     route==='command'?<Command session={session} open={inspect} review={()=>reports('Needs review')} reports={()=>reports()}/>:
     route==='operations'?<Operations session={session} mode={mode} replayCursor={replayCursor} onReplay={()=>setReplayCursor(0)}/>:
     route==='inspection'&&finding&&!reportInspection?<Inspection finding={finding} repair={repair} back={()=>go('reports')} decision={decisions[finding.id]} decide={mode==='demo'&&repair?.state==='awaiting approval'?(value)=>setDecisions({...decisions,[finding.id]:value}):undefined}/>:
     <Reports key={session.id} session={session} history={mode==='replay'?replays:[session]} onSession={id=>{setReplayId(id);setReplayCursor(null);go('reports');}} filter={filter} setFilter={setFilter} scope={scope} setScope={setScope}
      open={id=>inspect(id,true)} decisions={mode==='demo'?decisions:{}}
      selected={route==='inspection'?finding?.id:undefined}
      inspection={route==='inspection'&&finding?<Inspection finding={finding} repair={repair} back={()=>go('reports')} decision={decisions[finding.id]} decide={mode==='demo'&&repair?.state==='awaiting approval'?value=>setDecisions({...decisions,[finding.id]:value}):undefined}/>:undefined}/>}
    </Suspense>
   </>}
   </main>
   <aside className="aria" aria-label="ARIA orchestrator">
    <div data-avatar-model={model?.id} className={`aria-stage ${camera==='room'?'aria-room':''}`}>
     <div className="stage-meta"><span><Radio size={14}/> {dormant?'Orchestrator':'ARIA'}</span></div>
     {modelUrl?<Suspense fallback={<div className="avatar-placeholder"><i/><span>Loading renderer</span></div>}><Avatar state={state} modelUrl={modelUrl} still={still} viseme={voice.viseme} room={dormant&&camera==='room'} interactive={dormant} emote={emote} idle={idle} onEmoteEnd={finished=>setEmote(current=>current===finished?null:current)}/></Suspense>:
      <div className="avatar-placeholder">
       {checkingModel||model?<span role="status">Loading ARIA model</span>:<button className="link-button" onClick={()=>avatarImport.current?.click()}>Load local ARIA model</button>}

      </div>}
     <EmotePanel visible={dormant} available={Boolean(modelUrl)} source={modelOrigin} playback={emote} onPlayback={setEmote}/>
     {dormant&&<details className="avatar-picker">
      <summary><UserRound size={15} aria-hidden="true"/> Avatar model</summary>
      <div className="avatar-options">
       {avatarIds.map(id=><button key={id} type="button" aria-pressed={model?.id===id} onClick={()=>setAvatarRequest({id,startup:false})}>{avatarModels[id].label}</button>)}
       <button type="button" onClick={()=>avatarImport.current?.click()}><Upload size={14}/> Choose local VRM</button>
       {checkingModel&&<small role="status">Loading avatar…</small>}
       {modelError&&!showLink&&<small role="alert">{modelError}</small>}
       <small>Models by pixiv VRoid Project</small>
      </div>
     </details>}
     {dormant&&<div className="stage-controls" aria-label="ARIA camera">
       <button aria-label="Portrait camera" aria-pressed={camera==='portrait'} title="Portrait camera" onClick={()=>setCamera('portrait')}><Focus size={17}/></button>
       <button aria-label="Room camera" aria-pressed={camera==='room'} title="Room camera" onClick={()=>setCamera('room')}><Mountain size={17}/></button>
     </div>}
     <div className="stage-name"><div><strong>ARIA</strong><small key={dormant?camera:'session'}>{dormant?(camera==='room'?'Indoor studio':'Alpine terrace'):'NightShift orchestrator'}</small>{model&&dormant&&<small className="avatar-credit">Model by pixiv VRoid Project</small>}</div>{!dormant&&<Tag state={state}/>}</div>
    </div>
    <div className="conversation">
      {!dormant&&<h2>Talk to ARIA</h2>}
      {answer?<p className="answer" role="status">{answer}</p>:!dormant&&<div className="prompt-list">{prompts.map(p=><button key={p} disabled={!session} onClick={()=>ask(p)}>{p}<ArrowRight size={13}/></button>)}</div>}
      <form onSubmit={submit}><input aria-label="Ask ARIA" placeholder={session?'Ask about this shift…':'Connect a session to ask ARIA'} value={question} onChange={e=>setQuestion(e.target.value)} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} disabled={!session}/><button aria-label="Send question" type="submit" disabled={!question.trim()||!session}><Send size={16}/></button></form>
    </div>
   </aside>
  </div>
  <footer className="statusbar"><span><i/> {mode==='demo'?'DEMO FIXTURES':mode==='replay'?'RECORDED AUDIT':connected?'LOCAL ARTIFACT CONNECTED':'LOCAL ARTIFACT DISCONNECTED'}</span><span>{dormant?'SHIFT HANDOVER':session?'READ-ONLY EVIDENCE':'AWAITING SOURCE'}</span><span><GitBranch size={12}/> {session?.branch??'BRANCH UNAVAILABLE'}</span></footer>
 </div>;
}
