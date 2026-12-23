import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm';
import type { Stage } from './model';
import { retargetEmote } from './emotes';
import type { EmotePlayback } from './aria-emotes';

const poses:Record<Stage,[number,number,number]> = {
  dormant:[.21,-.17,-.02], awakening:[.05,0,0], idle:[0,0,0], listening:[-.07,.12,.06],
  thinking:[-.07,-.16,-.04], speaking:[0,.01,.03], presenting:[-.03,-.08,0],
  concerned:[.11,-.06,-.06], 'awaiting approval':[.04,.08,.06], 'celebrating verified completion':[-.12,0,.09],
};

export default function Avatar({state,modelUrl,still,viseme,room,interactive,emote,idle,onEmoteEnd}:{state:Stage;modelUrl:string;still:boolean;viseme:number;room:boolean;interactive:boolean;emote:EmotePlayback|null;idle:EmotePlayback|null;onEmoteEnd:(emote:EmotePlayback)=>void}) {
  const host=useRef<HTMLDivElement>(null);
  const controls=useRef({state,still,viseme,room,interactive});
  const rotation=useRef(0);
  const drag=useRef<{pointer:number;x:number;yaw:number}|null>(null);
  const playback=useRef({emote,idle,onEmoteEnd});
  const [status,setStatus]=useState<'loading'|'ready'|'unavailable'>('loading');
  useEffect(()=>{
    controls.current={state,still,viseme,room,interactive};
    if(!interactive)rotation.current=0;
  },[state,still,viseme,room,interactive]);
  useEffect(()=>{playback.current={emote,idle,onEmoteEnd};},[emote,idle,onEmoteEnd]);
  useEffect(()=>{
    const el=host.current!;
    let renderer:THREE.WebGLRenderer;
    try {renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});}
    catch {setStatus('unavailable');return;}
    setStatus('loading');
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(32,1,.1,10);
    scene.add(new THREE.HemisphereLight('#f7eef6','#617086',1.08));
    const key=new THREE.DirectionalLight('#ffe6ce',1.23);
    key.position.set(-2,3,4);scene.add(key);
    const rim=new THREE.DirectionalLight('#efb7c8',.96);
    rim.position.set(3,2,-2);scene.add(rim);
    const loader=new GLTFLoader();
    loader.register(parser=>new VRMLoaderPlugin(parser));
    let disposed=false;
    let vrm:VRM|undefined;
    let frame=0;
    let previous=0;
    let elapsed=0;
    let nextBlink=2.6;
    let mouth=0;
    let height=1.55;
    let hipsHeight=.85;
    let eyeHeight=1.44;
    let head:THREE.Object3D|null|undefined;
    let chest:THREE.Object3D|null|undefined;
    let previousRoom=controls.current.room;
    let previousInteractive=controls.current.interactive;
    let front=0;
    let mixer:THREE.AnimationMixer|undefined;
    let currentEmote:EmotePlayback|null=null;
    let activeClip:THREE.AnimationClip|undefined;
    let motionRange={low:0,high:0};
    let finished=false;
    const frameCamera=()=>{
      if (!el.clientWidth || !el.clientHeight) return;
      camera.aspect=el.clientWidth/el.clientHeight;
      const {room,interactive}=controls.current;
      camera.clearViewOffset();
      if(activeClip&&currentEmote?.framing==='full'){
        el.dataset.cameraFraming='full';
        const floor=motionRange.low*hipsHeight;
        const ceiling=height+motionRange.high*hipsHeight;
        const target=(floor+ceiling)/2;
        const fit=Math.min(1,camera.aspect/.75);
        const distance=(ceiling-floor)/(1.55*fit*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
        camera.position.set(0,target,distance);
        camera.lookAt(0,target,0);
        return;
      }
      if(interactive&&!room){
        el.dataset.cameraFraming='portrait';
        // Keep an eye-level camera and shift its crop down to frame head to waist.
        const span=(height-hipsHeight-.04)/.86;
        const centre=height-.36*span;
        const distance=span/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
        camera.position.set(0,eyeHeight,distance);
        camera.lookAt(0,eyeHeight,0);
        camera.setViewOffset(el.clientWidth,el.clientHeight,0,(eyeHeight-centre)/span*el.clientHeight,el.clientWidth,el.clientHeight);
        return;
      }
      el.dataset.cameraFraming=room?'room':'compact';
      const target=height*(room?.63:.82);
      const distance=room?2.06:1.32;
      camera.position.set(0,target+.04,camera.aspect<.78?distance+.16:distance);
      camera.lookAt(0,target,0);
      camera.updateProjectionMatrix();
    };
    const resize=()=>{
      frameCamera();
      renderer.setSize(el.clientWidth,el.clientHeight,false);
    };
    const observer=new ResizeObserver(resize);
    observer.observe(el);
    el.append(renderer.domElement);
    resize();
    function stopEmote(){
      if(!activeClip||!mixer)return;
      mixer.stopAllAction();
      mixer.uncacheClip(activeClip);
      activeClip=undefined;
      delete el.dataset.playingEmote;
      if(vrm?.lookAt)vrm.lookAt.autoUpdate=true;
    }
    function draw(now:number) {
      frame=requestAnimationFrame(draw);
      if (!vrm || document.hidden || now-previous<30) return;
      const frameTime=previous?(now-previous)/1000:.016;
      const dt=Math.min(.05,frameTime);
      previous=now;
      elapsed+=dt;
      const {state,still,viseme,room,interactive}=controls.current;
      const request=(interactive?playback.current.emote:null)??(!still?playback.current.idle:null);
      if(request!==currentEmote){
        stopEmote();
        currentEmote=request;
        finished=false;
        if(request&&mixer){
          activeClip=retargetEmote(request.clip,vrm,request.framing==='portrait');
          el.dataset.playingEmote=request.clip.id;
          motionRange={low:0,high:0};
          const lift=request.clip.tracks.find(track=>track.height)?.height;
          if(lift)for(const sample of lift){
            motionRange.low=Math.min(motionRange.low,sample);
            motionRange.high=Math.max(motionRange.high,sample);
          }
          const action=mixer.clipAction(activeClip);
          action.setLoop(request.loop?THREE.LoopRepeat:THREE.LoopOnce,request.loop?Infinity:1);
          action.clampWhenFinished=true;
          action.play();
          if(vrm.lookAt)vrm.lookAt.autoUpdate=request.framing==='portrait';
        }
        frameCamera();
      }
      if(room!==previousRoom||interactive!==previousInteractive){
        previousRoom=room;previousInteractive=interactive;frameCamera();
      }
      const portrait=interactive&&!room;
      const [x,y,z]=poses[state];
      const sway=still?0:Math.sin(elapsed*1.55);
      const ease=still?1:Math.min(1,dt*5);
      vrm.scene.rotation.y=THREE.MathUtils.lerp(vrm.scene.rotation.y,front+(portrait?0:-.10)+rotation.current,ease);
      if(head&&!activeClip) {
        head.rotation.x=THREE.MathUtils.lerp(head.rotation.x,portrait?sway*.012:x+sway*.018,ease);
        head.rotation.y=THREE.MathUtils.lerp(head.rotation.y,portrait?0:y+sway*.025,ease);
        head.rotation.z=THREE.MathUtils.lerp(head.rotation.z,z,ease);
      }
      if(chest&&!activeClip) chest.rotation.x=sway*.012;
      if(activeClip)mixer?.update(Math.min(.2,frameTime));
      if(elapsed>nextBlink+.19) nextBlink=elapsed+3.1+Math.sin(elapsed)*.8;
      const blink=elapsed>=nextBlink?Math.sin(Math.min(1,(elapsed-nextBlink)/.19)*Math.PI):0;
      const expr=vrm.expressionManager;
      expr?.setValue('blink',state==='dormant'?.72:still?0:blink);
      expr?.setValue('happy',state==='celebrating verified completion'?.56:state==='awakening'?.27:0);
      expr?.setValue('sad',state==='concerned'?.25:0);
      const talking=state==='speaking'&&!still;
      mouth=THREE.MathUtils.lerp(mouth,talking?viseme:0,Math.min(1,dt*13));
      expr?.setValue('aa',mouth);
      vrm.update(still?0:dt);
      renderer.render(scene,camera);
      if(finished&&currentEmote){
        playback.current.onEmoteEnd(currentEmote);
        stopEmote();
        frameCamera();
        finished=false;
      }
    }
    const onContextLost=(event:Event)=>{event.preventDefault();cancelAnimationFrame(frame);setStatus('unavailable');};
    renderer.domElement.addEventListener('webglcontextlost',onContextLost);
    loader.loadAsync(modelUrl).then(gltf=>{
      const model=gltf.userData.vrm as VRM|undefined;
      if (!model || disposed) {
        VRMUtils.deepDispose(gltf.scene);
        if (!disposed) setStatus('unavailable');
        return;
      }
      vrm=model;
      VRMUtils.rotateVRM0(vrm);
      VRMUtils.removeUnnecessaryVertices(vrm.scene);
      vrm.scene.traverse(object=>{if(object instanceof THREE.SkinnedMesh) object.frustumCulled=false;});
      scene.add(vrm.scene);
      head=vrm.humanoid.getNormalizedBoneNode('head');
      chest=vrm.humanoid.getNormalizedBoneNode('chest');
      const top=head?.getWorldPosition(new THREE.Vector3()).y;
      if(top && top>.5) height=top+.21;
      const hips=vrm.humanoid.getNormalizedBoneNode('hips')?.getWorldPosition(new THREE.Vector3()).y;
      if(hips!==undefined&&hips<height-.25)hipsHeight=hips;
      eyeHeight=vrm.humanoid.getNormalizedBoneNode('leftEye')?.getWorldPosition(new THREE.Vector3()).y??height-.12;
      if(vrm.lookAt)vrm.lookAt.target=camera;
      for(const side of ['left','right'] as const){
        const shoulder=vrm.humanoid.getNormalizedBoneNode(`${side}UpperArm`);
        const elbow=vrm.humanoid.getNormalizedBoneNode(`${side}LowerArm`);
        if(!shoulder?.parent||!elbow)continue;
        const rest=elbow.getWorldPosition(new THREE.Vector3()).sub(shoulder.getWorldPosition(new THREE.Vector3())).normalize();
        const relaxed=new THREE.Vector3(Math.sign(rest.x)*.36,-1,0).normalize();
        const parentInverse=shoulder.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
        // Align the arm in its parent's frame rather than assuming the same axes in VRM 0 and VRM 1.
        shoulder.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(
          rest.applyQuaternion(parentInverse),relaxed.applyQuaternion(parentInverse),
        ));
      }
      front=vrm.scene.rotation.y;
      mixer=new THREE.AnimationMixer(vrm.scene);
      mixer.addEventListener('finished',()=>{finished=true;});
      vrm.update(0);
      vrm.scene.updateMatrixWorld(true);
      vrm.springBoneManager?.reset();
      resize();
      setStatus('ready');
      frame=requestAnimationFrame(draw);
    }).catch(()=>{if(!disposed) setStatus('unavailable');});
    return ()=>{
      disposed=true;observer.disconnect();cancelAnimationFrame(frame);
      renderer.domElement.removeEventListener('webglcontextlost',onContextLost);
      stopEmote();
      if(vrm) VRMUtils.deepDispose(vrm.scene);
      renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
    };
  },[modelUrl]);
  return <div className="avatar-render" data-model-status={status}>
    <div ref={host} className={`avatar-canvas ${interactive?'avatar-interactive':''}`} aria-hidden="true"
      style={{visibility:status==='ready'?'visible':'hidden'}}
      onPointerDown={event=>{
        if(!interactive||event.button!==0)return;
        drag.current={pointer:event.pointerId,x:event.clientX,yaw:rotation.current};
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event=>{
        const start=drag.current;
        if(start?.pointer===event.pointerId)rotation.current=start.yaw+(event.clientX-start.x)*.009;
      }}
      onLostPointerCapture={()=>{drag.current=null;}}
    />
    {status!=='ready'&&<div className="avatar-placeholder"><i/><span>{status==='loading'?'Loading ARIA model':'3D link unavailable'}</span></div>}
  </div>;
}
