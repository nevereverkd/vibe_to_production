import { useState } from 'react';
import { BookOpen, Boxes, Bug, FlaskConical, Gauge, KeyRound, Package, Search, ShieldCheck, TriangleAlert } from 'lucide-react';
import { scopeNames, scopes } from './model';
import type { ScopeProfile } from './local';

const plugins={
 secrets:[KeyRound,'Find accidentally committed credentials.'],
 security:[ShieldCheck,'Review security policy and static analysis.'],
 bugs:[Bug,'Find likely correctness defects.'],
 build:[Package,'Collect approved production build receipts.'],
 tests:[FlaskConical,'Collect test execution and coverage evidence.'],
 dependencies:[Boxes,'Review lockfiles and dependency advisories.'],
 errorHandling:[TriangleAlert,'Inspect exception handling and retry paths.'],
 performance:[Gauge,'Find bundle and runtime measurement opportunities.'],
 docs:[BookOpen,'Check project setup and documentation.'],
} as const;

export function PluginCatalog({profile,onChange}:{profile:ScopeProfile;onChange:(next:ScopeProfile)=>void}){
 const [query,setQuery]=useState('');
 const search=query.trim().toLowerCase();
 const matching=scopes.filter(id=>`${scopeNames[id]} ${plugins[id][1]}`.toLowerCase().includes(search));
 return <div className="plugin-catalog">
  <div className="catalog-toolbar">
   <label className="searchbox"><Search size={16}/><input type="search" aria-label="Search plugins" placeholder="Search plugins" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <span className="micro" role="status">{scopes.filter(id=>profile[id]).length} enabled</span>
  </div>
  <div className="catalog-grid">{matching.map(id=>{
   const [Icon,description]=plugins[id];
   return <label className="catalog-item" key={id}>
    <span className="plugin-icon"><Icon size={17}/></span>
    <span><strong>{scopeNames[id]}</strong><small>{description}</small></span>
    <input type="checkbox" role="switch" aria-label={scopeNames[id]} checked={Boolean(profile[id])} onChange={e=>onChange({...profile,[id]:e.target.checked})}/>
   </label>;
  })}</div>
  {!matching.length&&<p>No plugins match this search.</p>}
 </div>;
}
