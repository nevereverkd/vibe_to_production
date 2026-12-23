import { useCallback, useEffect, useRef, useState } from 'react';
type Playback = 'idle'|'playing'|'paused'|'ended';
export function useSpeech(){
  const [playback,setPlayback]=useState<Playback>('idle');
  const [muted,setMuted]=useState(false);
  const [speaking,setSpeaking]=useState(false);
  const [caption,setCaption]=useState('');
  const [step,setStep]=useState(0);
  const [viseme,setViseme]=useState(0);
  const [silent,setSilent]=useState(false);
  const active=useRef({lines:[] as string[],index:0,token:0,timer:0,remaining:0,started:0,speech:false,paused:false,word:0});
  const mute=useRef(false);
  const engine=typeof window.speechSynthesis?.speak==='function'?window.speechSynthesis:null;
  const clear=useCallback(()=>{
    const run=active.current;
    run.token++;
    clearTimeout(run.timer);
    engine?.cancel();
    setSpeaking(false);setViseme(0);
  },[engine]);
  const startLine=useCallback(function advance(){
    const run=active.current;
    const line=run.lines[run.index];
    if(!line){setSpeaking(false);setViseme(0);setPlayback('ended');return;}
    const token=++run.token;
    setStep(run.index);
    setCaption(line);
    setPlayback('playing');
    run.paused=false;
    run.started=performance.now();
    const finish=()=>{
      if(run.token!==token || run.paused) return;
      clearTimeout(run.timer);run.token++;run.index++;run.remaining=0;run.word=0;
      setSpeaking(false);setViseme(0);advance();
    };
    const fallback=()=>{
      if(run.token!==token || run.paused)return;
      setSpeaking(false);setViseme(0);run.speech=false;setSilent(!mute.current);
      run.remaining=run.remaining || Math.max(2400,line.split(' ').length*315);
      run.started=performance.now();
      run.timer=window.setTimeout(finish,run.remaining);
    };
    if(!engine || mute.current){fallback();return;}
    const utterance=new SpeechSynthesisUtterance(line.slice(run.word));
    utterance.lang='en-US';
    const voices=engine.getVoices().filter(v=>v.localService&&v.lang.startsWith('en'));
    utterance.voice=voices.find(v=>/zira|samantha|aria/i.test(v.name))??voices[0]??null;
    utterance.rate=.92;
    const offset=run.word;
    if (!utterance.voice) {fallback();return;}
    run.speech=true;
    utterance.onstart=()=>{
      if(run.token!==token || run.paused)return;
      clearTimeout(run.timer);
      setSilent(false);setSpeaking(true);setViseme(.24);
      run.timer=window.setTimeout(()=>{if(run.token===token){engine.cancel();fallback();}},Math.max(8000,line.length*125));
    };
    utterance.onboundary=e=>{if(run.token===token){run.word=offset+e.charIndex;setViseme(.23+(e.charIndex%5)*.1);}};
    utterance.onend=finish;
    utterance.onerror=()=>{if(run.token===token){clearTimeout(run.timer);fallback();}};
    run.timer=window.setTimeout(()=>{if(run.token===token){run.token++;engine.cancel();advanceSilent();}},1600);
    const advanceSilent=()=>{
      const fallbackToken=run.token;
      run.speech=false;setSilent(true);
      run.remaining=Math.max(2400,line.split(' ').length*315);
      run.started=performance.now();
      run.timer=window.setTimeout(()=>{
        if(run.token!==fallbackToken || run.paused)return;
        run.index++;run.remaining=0;run.word=0;advance();
      },run.remaining);
    };
    engine.speak(utterance);
  },[engine]);
  const play=useCallback((lines:string[])=>{
    clear();
    Object.assign(active.current,{lines,index:0,word:0,remaining:0});
    startLine();
  },[clear,startLine]);
  function pause(){
    const run=active.current;
    if(!run.speech) run.remaining=Math.max(100,run.remaining-(performance.now()-run.started));
    run.paused=true;clear();setPlayback('paused');
  }
  function toggleMute(){
    mute.current=!mute.current;setMuted(mute.current);
    if(playback==='playing'){clear();startLine();}
  }
  const stop=useCallback(()=>{clear();setPlayback('idle');setCaption('');setStep(0);},[clear]);
  useEffect(()=>()=>{clearTimeout(active.current.timer);engine?.cancel();},[engine]);
  return {play,pause,resume:startLine,stop,toggleMute,playback,muted,speaking,caption,step,viseme,silent};
}
