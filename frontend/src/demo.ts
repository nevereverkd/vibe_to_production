import { scopes, type Finding, type Session, type Repair, type ScopeReceipt } from './model';
const startedAt='2026-12-22T00:10:00Z';
const finishedAt='2026-12-22T06:24:00Z';
function finding(id: string, scope: Finding['scope'], severity: Finding['severity'], title: string, file: string, line: number, evidence: string, recommendation: string, fixable=true): Finding {
  return {id,scope,severity,title,file,line,evidence,recommendation,fixable,source:'static',confidence:.97,rule:`${scope}/${id}`};
}
const findings = [
  finding('route-split','performance','medium','Defer the editor bundle','src/routes.tsx',22,'The editor is in the initial dashboard chunk. The demo cold build reports 478 kB of initial JavaScript.','Load the editor on demand. Verify the route fallback and compare production build sizes.'),
  finding('docs-drift','docs','low','Update the local setup guide','README.md',41,'The installation command in the guide refers to the old script name.','Use the command declared in package.json and verify it in a disposable checkout.'),
  finding('timeout-state','errorHandling','medium','Preserve filter state after a timeout','src/search/useSearch.ts',74,'The timeout fallback clears the active filters.','Preserve the prior filters and surface an inline retry.'),
  finding('retention','security','high','Review export retention','src/export/retention.ts',19,'The export retention period is configured for 90 days. The repository policy calls for a shorter window.','Confirm the required retention window with the data owner before changing production behavior.'),
  finding('lock-drift','dependencies','medium','Review the lockfile update','package-lock.json',306,'A maintenance update is available for the chart rendering dependency.','Review the upstream changes and verify chart rendering before updating the lockfile.'),
  finding('empty-results','bugs','medium','Keep pagination stable after deletion','src/list/pagination.ts',62,'The page counter can exceed the number of pages after deleting a row.','Clamp the current page to the last available page.'),
  finding('search-coverage','tests','low','Cover empty search results','tests/search.test.ts',32,'The suite has no assertion for a successful request with zero matches.','Add a regression test around the empty state.'),
  finding('chunk-budget','build','low','Set a budget for the initial bundle','vite.config.ts',11,'The build emits size measurements without a project budget.','Agree on a project bundle budget before adding a gating check.',false),
];
const passed=(name:string,detail:string)=>({name,detail,state:'passed' as const});
const repairs: Repair[]=[
  {
    findingId:'route-split',state:'verified',plan:{findingId:'route-split',risk:'safe',instruction:'Load the editor on demand and preserve the existing route boundary.',allowedFiles:['src/routes.tsx'],maxChangedLines:18},
    diff:`@@ -1,4 +1,5 @@
-import { Editor } from './Editor'
+import { lazy } from 'react'
+const Editor = lazy(() => import('./Editor'))
\x20
 export const routes = [
   { path: '/editor', element: <Editor /> },
`,
    receipts:[passed('Production build','Succeeded in the repair worktree · 8.4 s'),passed('Test suite','128 / 128 passed · editor route exercised'),passed('SonarQube','Quality gate passed on demo commit b21d9f4')],
    plugin:{passed:true,checks:[{name:'Initial JavaScript transfer',passed:true,detail:'478 kB → 326 kB (−31.8%) in the same production build configuration'}]},
    commit:'b21d9f4',pr:{label:'PR #42 · Editor route split'},measurement:'152 kB less initial JavaScript',
  },{
    findingId:'docs-drift',state:'verified',plan:{findingId:'docs-drift',risk:'safe',instruction:'Update the setup command to match package.json.',allowedFiles:['README.md'],maxChangedLines:6},
    diff:'@@ -41 +41 @@\n-npm run serve\n+npm run dev',
    receipts:[passed('Production build','Succeeded · 8.2 s'),passed('Test suite','128 / 128 passed'),passed('SonarQube','Quality gate passed on demo commit c82af39')],
    plugin:{passed:true,checks:[{name:'Setup command',passed:true,detail:'Documented script exists in package.json'}]},commit:'c82af39',pr:{label:'PR #43 · Correct setup instructions'},
  },{
    findingId:'timeout-state',state:'failed',plan:{findingId:'timeout-state',risk:'safe',instruction:'Retain filters through timeout and retry.',allowedFiles:['src/search/useSearch.ts'],maxChangedLines:16},
    diff:'@@ -74 +74 @@\n-setFilters(defaultFilters)\n+showRetry()',
    receipts:[passed('Production build','Succeeded · 8.3 s'),{name:'Test suite',state:'failed',detail:'Retry re-used a cancelled request. 127 / 128 tests passed.'},{name:'SonarQube',state:'blocked',detail:'Test gate stopped publication.'}],
    reason:'A retry re-used the cancelled request. The regression test failed and publication was blocked.',
  },{
    findingId:'retention',state:'awaiting approval',plan:{findingId:'retention',risk:'review',instruction:'Ask the data owner to confirm the desired export retention policy.',allowedFiles:['src/export/retention.ts'],maxChangedLines:4},
    receipts:[],reason:'A retention change affects existing customer exports and requires the data owner’s approval.',
  },{
    findingId:'lock-drift',state:'awaiting approval',plan:{findingId:'lock-drift',risk:'review',instruction:'Review the chart dependency release and visual baselines.',allowedFiles:['package-lock.json'],maxChangedLines:30},
    receipts:[],reason:'The dependency update may alter analytics charts. Visual review is required.',
  }
];
const scopeReceipts:ScopeReceipt[]=scopes.map((scope,index)=>({
  scope,status:'completed',findings:findings.filter(f=>f.scope===scope),limitations:[], durationMs:840+index*192,
  toolCalls:[],coverage:{languages:['TypeScript'],method:'Demo scope receipt'}
}));
export const demo:Session={
  id:'NS-024',project:'studio / chronicle',branch:'main',startedAt,finishedAt,status:'Shift complete',provider:'Local inference · fixture',
  findings,repairs,scopeReceipts,events:[
    {at:startedAt,title:'Shift started',detail:'Repository snapshot pinned · main',state:'completed'},
    {at:'2026-12-22T01:16:00Z',title:'Audit receipts collected',detail:'9 scopes · 8 findings recorded',state:'completed'},
    {at:'2026-12-22T02:42:00Z',title:'Editor route split verified',detail:'Build, tests, SonarQube and bundle measurement passed',state:'verified',findingId:'route-split'},
    {at:'2026-12-22T03:38:00Z',title:'Documentation repair verified',detail:'Setup instructions match project scripts',state:'verified',findingId:'docs-drift'},
    {at:'2026-12-22T04:07:00Z',title:'Timeout repair rejected',detail:'Regression test failed · publication blocked',state:'failed',findingId:'timeout-state'},
    {at:finishedAt,title:'Handover ready',detail:'2 decisions awaiting review',state:'awaiting approval'},
  ]
};
