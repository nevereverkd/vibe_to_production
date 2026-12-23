import {
 AnimationClip, Euler, LoadingManager, Matrix3, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack,
} from 'three';
import { VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm';
import type { Object3D } from 'three';

const bodyBones: Record<string,VRMHumanBoneName> = {
 Hips:'hips', Spine:'spine', Spine1:'chest', Spine2:'upperChest', Neck:'neck', Head:'head',
 LeftShoulder:'leftShoulder', LeftArm:'leftUpperArm', LeftForeArm:'leftLowerArm', LeftHand:'leftHand',
 RightShoulder:'rightShoulder', RightArm:'rightUpperArm', RightForeArm:'rightLowerArm', RightHand:'rightHand',
 LeftUpLeg:'leftUpperLeg', LeftLeg:'leftLowerLeg', LeftFoot:'leftFoot', LeftToeBase:'leftToes',
 RightUpLeg:'rightUpperLeg', RightLeg:'rightLowerLeg', RightFoot:'rightFoot', RightToeBase:'rightToes',
};
for(const side of ['Left','Right'] as const){
 const hand=side==='Left'?'left':'right';
 for(const finger of ['Thumb','Index','Middle','Ring','Pinky'] as const){
  const name=finger==='Pinky'?'Little':finger;
  const joints=finger==='Thumb'?['Metacarpal','Proximal','Distal']:['Proximal','Intermediate','Distal'];
  joints.forEach((joint,index)=>{
   bodyBones[side+'Hand'+finger+(index+1)]=(hand+name+joint) as VRMHumanBoneName;
  });
 }
}

type RigTrack = {
 bone:VRMHumanBoneName;
 times:Float32Array;
 rotation?:Float32Array;
 height?:Float32Array;
};

export type EmoteClip = {
 id:string;
 label:string;
 fileName:string;
 duration:number;
 boneCount:number;
 tracks:RigTrack[];
};

const blankImage='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const maxFileSize=32*1024*1024;
const boneName=(name:string)=>bodyBones[name.split(/[|:]/).at(-1)?.replace(/^mixamorig\d*/i,'')??''];

function legLength(getBone:(bone:VRMHumanBoneName)=>Object3D|null|undefined){
 const lengths:number[]=[];
 for(const side of ['left','right'] as const){
  const thigh=getBone(`${side}UpperLeg`)?.getWorldPosition(new Vector3());
  const knee=getBone(`${side}LowerLeg`)?.getWorldPosition(new Vector3());
  const ankle=getBone(`${side}Foot`)?.getWorldPosition(new Vector3());
  if(thigh&&knee&&ankle){
   const length=thigh.distanceTo(knee)+knee.distanceTo(ankle);
   if(Number.isFinite(length)&&length>1e-4)lengths.push(length);
  }
 }
 return lengths.length?lengths.reduce((total,length)=>total+length,0)/lengths.length:0;
}

export async function importMixamoFbx(file:File):Promise<EmoteClip[]>{
 if(!/\.fbx$/i.test(file.name))throw new Error('Choose a Mixamo .fbx animation.');
 if(!file.size||file.size>maxFileSize)throw new Error('Choose a non-empty FBX file under 32 MB.');
 const {FBXLoader}=await import('three/addons/loaders/FBXLoader.js');
 const blobs=new Set<string>();
 const manager=new LoadingManager().setURLModifier(url=>{
  if(url.startsWith('blob:'))blobs.add(url);
  return blankImage;
 });
 const asset=new FBXLoader(manager).parse(await file.arrayBuffer(),'');
 try{
  asset.updateMatrixWorld(true);
  const rig=new Map<VRMHumanBoneName,Object3D>();
  asset.traverse(node=>{
   const bone=boneName(node.name);
   if(bone&&!rig.has(bone))rig.set(bone,node);
  });
  const sourceLeg=legLength(bone=>rig.get(bone));
  const imported:EmoteClip[]=[];
  const filename=file.name.replace(/\.fbx$/i,'');
  for(const [index,clip] of asset.animations.entries()){
   if(!Number.isFinite(clip.duration)||clip.duration<=0)continue;
   const tracks:RigTrack[]=[];
   for(const track of clip.tracks){
    const dot=track.name.lastIndexOf('.');
    const nodeName=track.name.slice(0,dot);
    const bone=boneName(nodeName);
    const node=asset.getObjectByName(nodeName);
    if(dot<1||!bone||!node||!track.times.length)continue;
    const times=Float32Array.from(track.times);
    if(track instanceof QuaternionKeyframeTrack&&track.values.length===times.length*4){
     const rest=node.getWorldQuaternion(new Quaternion()).invert();
     const parent=node.parent?.getWorldQuaternion(new Quaternion())??new Quaternion();
     const rotation=Float32Array.from(track.values);
     const sample=new Quaternion();
     for(let i=0;i<rotation.length;i+=4)sample.fromArray(rotation,i).premultiply(parent).multiply(rest).normalize().toArray(rotation,i);
     tracks.push({bone,times,rotation});
    }else if(bone==='hips'&&sourceLeg&&track instanceof VectorKeyframeTrack&&track.values.length===times.length*3){
     // FBX exports can have rotated or scaled parents. Measure motion in stage space,
     // relative to the first frame, and use leg length rather than the hip's local Y.
     const stageAxes=new Matrix3();
     if(node.parent)stageAxes.setFromMatrix4(node.parent.matrixWorld);
     const start=new Vector3().fromArray(track.values);
     const sample=new Vector3();
     const height=Float32Array.from(times,(_,i)=>{
      const vertical=sample.fromArray(track.values,i*3).sub(start).applyMatrix3(stageAxes).y/sourceLeg;
      return Math.max(-.8,Math.min(.8,vertical));
     });
     if(height.every(Number.isFinite))tracks.push({bone,times,height});
    }
   }
   const boneCount=new Set(tracks.filter(track=>track.rotation).map(track=>track.bone)).size;
   if(boneCount<3)continue;
   const embedded=clip.name.trim();
   const label=embedded&&!/^(mixamo(?:\.com)?|take\s*\d*|default)$/i.test(embedded)?embedded
    :asset.animations.length>1?`${filename} · ${index+1}`:filename;
   imported.push({
    id:`${file.name}:${file.size}:${file.lastModified}:${index}`,
    label,fileName:file.name,duration:clip.duration,boneCount,tracks,
   });
  }
  if(!imported.length)throw new Error('No Mixamo humanoid animation was found. Export FBX with a Mixamo rig and animated keyframes.');
  return imported;
 }finally{
  VRMUtils.deepDispose(asset);
  for(const url of blobs)URL.revokeObjectURL(url);
 }
}

export function retargetEmote(emote:EmoteClip,vrm:VRM,portrait=false){
 const legacy=vrm.meta.metaVersion==='0';
 const hips=vrm.humanoid.getNormalizedBoneNode('hips');
 const scale=legLength(bone=>vrm.humanoid.getNormalizedBoneNode(bone));
 const tracks=[];
 for(const track of emote.tracks){
  const node=vrm.humanoid.getNormalizedBoneNode(track.bone);
  if(!node)continue;
  if(track.rotation){
   const values=legacy?track.rotation.map((value,index)=>index%2===0?-value:value):track.rotation.slice();
   if(portrait&&track.bone==='hips'){
    const pitchRoll=new Euler(0,0,0,'YXZ');
    const orientation=new Quaternion();
    for(let i=0;i<values.length;i+=4){
     pitchRoll.setFromQuaternion(orientation.fromArray(values,i),'YXZ');
     pitchRoll.y=0;
     orientation.setFromEuler(pitchRoll).toArray(values,i);
    }
   }
   tracks.push(new QuaternionKeyframeTrack(node.name+'.quaternion',track.times,values));
  }else if(track.height&&hips){
   const values=new Float32Array(track.height.length*3);
   track.height.forEach((height,index)=>{
    values[index*3]=hips.position.x;
    values[index*3+1]=hips.position.y+height*scale;
    values[index*3+2]=hips.position.z;
   });
   tracks.push(new VectorKeyframeTrack(node.name+'.position',track.times,values));
  }
 }
 return new AnimationClip(emote.label,emote.duration,tracks);
}
