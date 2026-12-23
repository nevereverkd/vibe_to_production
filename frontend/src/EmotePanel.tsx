import { useEffect, useRef, useState } from 'react';
import { Play, Square, Waves } from 'lucide-react';
import { ariaEmotes, loadAriaEmote, type EmotePlayback } from './aria-emotes';
import type { EmoteClip } from './emotes';

export function EmotePanel({visible,available,source,playback,onPlayback}:{
 visible:boolean; available:boolean; source:string; playback:EmotePlayback|null; onPlayback:(next:EmotePlayback|null)=>void;
}){
 const [clips,setClips]=useState<Partial<Record<string,EmoteClip>>>({});
 const [loading,setLoading]=useState('');
 const [error,setError]=useState('');
 const [loop,setLoop]=useState(false);
 const request=useRef<AbortController|null>(null);

 useEffect(()=>{
  if(!visible){
   request.current?.abort();
   setLoading('');
  }
  return()=>request.current?.abort();
 },[visible]);

 async function play(preset:typeof ariaEmotes[number]){
  request.current?.abort();
  const controller=new AbortController();
  request.current=controller;
  setError('');
  setLoading(preset.id);
  try{
   const clip=await loadAriaEmote(source,preset);
   if(controller.signal.aborted)return;
   setClips(previous=>({...previous,[preset.id]:clip}));
   onPlayback({clip,loop,framing:preset.framing});
  }catch(err){
   if(!controller.signal.aborted)setError(err instanceof Error?err.message:'Could not load the emote.');
  }finally{
   if(!controller.signal.aborted)setLoading('');
  }
 }

 return <details className="emote-picker" hidden={!visible}>
  <summary><Waves size={15} aria-hidden="true"/> Emotes</summary>
  <div className="emote-options">
   <div className="emote-playback"><label><input type="checkbox" checked={loop} onChange={e=>{
    setLoop(e.target.checked);
    if(playback)onPlayback({...playback,loop:e.target.checked});
   }}/> Loop playback</label>
   <button type="button" className="link-button" disabled={!playback&&!loading} onClick={()=>{
    request.current?.abort();setLoading('');onPlayback(null);
   }}><Square size={14}/> Stop</button></div>
   {error&&<p role="alert" className="bad">{error}</p>}
   <ul className="emote-list">{ariaEmotes.map(preset=><li key={preset.id}>
    <button type="button" className="emote-play" disabled={!available} aria-pressed={playback?.clip.id===preset.id}
     onClick={()=>void play(preset)} aria-label={`Play ${preset.label}`}>
     <span><strong>{preset.label}</strong>{loading===preset.id?<small role="status">Loading…</small>:clips[preset.id]&&<small>{clips[preset.id]!.duration.toFixed(1)}s</small>}</span><Play size={15}/>
    </button>
   </li>)}</ul>
  </div>
 </details>;
}
