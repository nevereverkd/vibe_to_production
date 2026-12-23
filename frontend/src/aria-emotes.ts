import type { EmoteClip } from './emotes';

export const defaultIdle = {id:'idle',label:'Idle',filename:'Idle (3).fbx',framing:'portrait'} as const;
export const ariaEmotes = [
 defaultIdle,
 {id:'standard-idle',label:'Standard idle',filename:'Standard Idle.fbx',framing:'portrait'},
 {id:'talking',label:'Talking',filename:'Talking (1).fbx',framing:'portrait'},
 {id:'hip-hop',label:'Hip-hop dance',filename:'Hip Hop Dancing.fbx',framing:'full'},
 {id:'jumping-jacks',label:'Jumping jacks',filename:'Jumping Jacks.fbx',framing:'full'},
 {id:'victory',label:'Victory',filename:'Victory.fbx',framing:'full'},
] as const;

type EmotePreset = typeof ariaEmotes[number];
export type EmotePlayback = {clip:EmoteClip;loop:boolean;framing:EmotePreset['framing']};
const cachedClips = new Map<string,Promise<EmoteClip>>();

export function loadAriaEmote(source:string,preset:EmotePreset){
 const url=source+'/emote/'+preset.id;
 const cached=cachedClips.get(url);
 if(cached)return cached;
 const loading=(async()=>{
  const response=await fetch(url);
  if(!response.ok)throw new Error('The original ARIA emotes are unavailable in the local checkout.');
  const {importMixamoFbx}=await import('./emotes');
  const [parsed]=await importMixamoFbx(new File([await response.blob()],preset.filename));
  return {...parsed,id:preset.id,label:preset.label};
 })().catch(error=>{
  cachedClips.delete(url);
  throw error;
 });
 cachedClips.set(url,loading);
 return loading;
}
