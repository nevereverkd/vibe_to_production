import { useRef, useState, type ChangeEvent } from 'react';
import { ArrowRight, Download, FileText, FolderUp, GitBranch, Plus, Share2, Upload, X } from 'lucide-react';
import { PageTitle, Panel, Empty } from './ui';
import { saveJson, type ProjectDraft } from './local';

const cap=2*1024*1024;
const maxFiles=12;

async function encode(file:File){
 const buffer=new Uint8Array(await file.arrayBuffer());
 let data='';
 for(let offset=0;offset<buffer.length;offset+=8192)data+=String.fromCharCode(...buffer.subarray(offset,offset+8192));
 return {name:file.name,type:file.type,data:btoa(data)};
}

export default function ProjectDesk({draft,files,onSave,onFiles,toPipeline}:{draft:ProjectDraft;files:File[];onSave:(draft:ProjectDraft)=>boolean;onFiles:(files:File[])=>void;toPipeline:()=>void}){
 const [edit,setEdit]=useState(draft);
 const [status,setStatus]=useState('');
 const [pending,setPending]=useState(false);
 const picker=useRef<HTMLInputElement>(null);
 const importPicker=useRef<HTMLInputElement>(null);
 const selected=files.reduce((sum,file)=>sum+file.size,0);
 const changed=edit.prompt!==draft.prompt||edit.repo!==draft.repo||edit.branch!==draft.branch;
 const normalized=()=>({...edit,repo:edit.repo.trim(),branch:edit.branch.trim(),prompt:edit.prompt.trim(),updatedAt:new Date().toISOString()});
 function applyFiles(next:File[]){
   const unique=Array.from(new Map(next.map(f=>[`${f.name}:${f.size}:${f.lastModified}`,f])).values());
   if(unique.reduce((sum,file)=>sum+file.size,0)>cap||unique.length>maxFiles){setStatus('Choose up to 12 files totaling 2 MiB per workspace bundle.');return;}
   onFiles(unique);setStatus(`${unique.length} file${unique.length===1?'':'s'} attached locally.`);
 }
 function take(event:ChangeEvent<HTMLInputElement>){
   applyFiles([...files,...Array.from(event.currentTarget.files??[])]);
   event.currentTarget.value='';
 }
 function save(){
   const data=normalized();
   if(!data.repo||!data.branch||!data.prompt){setStatus('Enter a repository, branch and prompt before saving.');return false;}
   if(!onSave(data)){setStatus('The browser could not save this draft. You can export a workspace bundle.');return false;}
   setEdit(data);setStatus('Update brief saved on this device.');return true;
 }
 async function share(){
   const data=normalized();
   if(!data.repo||!data.branch||!data.prompt){setStatus('Enter a repository, branch and prompt before exporting.');return;}
   setPending(true);
   try{
    const attachments=await Promise.all(files.map(encode));
    saveJson('nightshift-workspace.json',{schema:'nightshift.workspace.v1',draft:data,attachments});
    setStatus('Workspace bundle exported.');
   }catch{setStatus('An attachment could not be read. Reattach it and try again.');}
   finally{setPending(false);}
 }
 async function openBundle(event:ChangeEvent<HTMLInputElement>){
   const file=event.currentTarget.files?.[0];
   event.currentTarget.value='';
   if(!file)return;
   try {
    if(file.size>3*1024*1024)throw new Error();
    const data=JSON.parse(await file.text());
    if(data.schema!=='nightshift.workspace.v1'||typeof data.draft?.repo!=='string'||typeof data.draft?.branch!=='string'||typeof data.draft?.prompt!=='string'||!Array.isArray(data.attachments)||data.attachments.length>maxFiles)throw new Error();
    const attachments:File[]=data.attachments.map((a:unknown)=>{
      if(!a||typeof a!=='object'||!('name' in a)||!('type' in a)||!('data' in a)||typeof a.name!=='string'||typeof a.type!=='string'||typeof a.data!=='string'||/[\\/]/.test(a.name))throw new Error();
      return new File([Uint8Array.from(atob(a.data),x=>x.charCodeAt(0))],a.name,{type:a.type});
    });
    if(attachments.reduce((sum,f)=>sum+f.size,0)>cap)throw new Error();
    setEdit({repo:data.draft.repo,branch:data.draft.branch,prompt:data.draft.prompt});
    onFiles(attachments);setStatus('Bundle opened locally. Review it before saving.');
   }catch{setStatus('Select a valid NightShift workspace bundle.');}
 }
 return <>
  <PageTitle eyebrow="Project workspace" title="Prepare a repo update" description="Write the brief and collect the files your reviewer needs." action={<button className="secondary" onClick={()=>importPicker.current?.click()}><FolderUp size={16}/> Open bundle</button>}/>
  <input ref={importPicker} hidden type="file" accept=".json" aria-label="Open workspace bundle" onChange={e=>void openBundle(e)}/>
  <div className="desk-cover"><div><GitBranch size={17}/><span>{edit.repo||'Repository draft'}</span><small>{edit.branch||'Branch'}</small></div></div>
  <Panel title="Update brief" aside={draft.updatedAt&&<span className="micro">{changed?'UNSAVED EDITS':'SAVED LOCALLY'}</span>}>
   <div className="form-fields"><label>Repository<input value={edit.repo} maxLength={180} onChange={e=>setEdit({...edit,repo:e.target.value})} placeholder="owner/repository"/></label><label>Branch<input value={edit.branch} maxLength={160} onChange={e=>setEdit({...edit,branch:e.target.value})} placeholder="main"/></label></div>
   <label className="prompt-editor">Prompt for ARIA<textarea value={edit.prompt} maxLength={12000} onChange={e=>setEdit({...edit,prompt:e.target.value})} placeholder="Describe the change, the files in scope, and how it should be verified." rows={7}/></label>
   <div className="desk-actions"><button className="secondary" onClick={save}>Save brief</button><button className="primary" onClick={()=>{if(save())toPipeline();}}>Review in pipeline <ArrowRight size={16}/></button></div>
  </Panel>
  <Panel title="Files for review" aside={<button className="secondary" onClick={()=>picker.current?.click()}><Plus size={15}/> Attach files</button>}>
   <input ref={picker} hidden type="file" multiple aria-label="Attach workspace files" onChange={take}/>
   {files.length?<ul className="desk-files">{files.map((f,i)=><li key={`${f.name}-${i}`}><FileText size={17}/><span>{f.name}</span><code>{Math.max(.1,f.size/1024).toFixed(1)} kB</code><button className="icon-button" aria-label={`Remove ${f.name}`} onClick={()=>applyFiles(files.filter((_,index)=>index!==i))}><X size={15}/></button></li>)}</ul>:<Empty>Drop files here or use Attach files.</Empty>}
   <div className="desk-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();applyFiles([...files,...Array.from(e.dataTransfer.files)]);}}><Upload size={16}/><span>{Math.round(selected/1024)} kB attached · local to this workspace</span></div>
   <div className="desk-actions"><span>Bundles include the contents of attached files.</span><button className="secondary" disabled={pending} onClick={()=>void share()}><Share2 size={16}/> Export share bundle</button></div>
  </Panel>
  <div className="desk-feedback" role="status">{status}</div>
 </>;
}
