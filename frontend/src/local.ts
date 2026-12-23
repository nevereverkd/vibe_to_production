export type ProjectDraft={repo:string;branch:string;prompt:string;updatedAt?:string};
export type ScopeProfile=Record<string,boolean>;

export function readLocal<T>(key:string,fallback:T):T{
 try {
  const value=localStorage.getItem(key);
  return value?JSON.parse(value) as T:fallback;
 }catch{return fallback;}
}

export function writeLocal(key:string,value:unknown){
 try {
  localStorage.setItem(key,JSON.stringify(value));
  return true;
 }catch{return false;}
}

export function saveJson(name:string,data:unknown){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const anchor=document.createElement('a');
 anchor.href=url;
 anchor.download=name;
 anchor.click();
 setTimeout(()=>URL.revokeObjectURL(url),5000);
}
