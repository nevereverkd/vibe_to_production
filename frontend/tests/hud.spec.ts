import { test,expect,type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
const fixture={
 schema:'nightshift.audit.v2',runId:'test-replay',project:'Browser test repository',startedAt:'2026-12-22T06:00:00Z',finishedAt:'2026-12-22T06:00:12Z',
 inventory:{units:[],languages:{},additionalLocks:[],limits:[]},tools:[],execution:[],releaseGate:'unverified',targetUnchanged:true,
 totals:{findings:0,byStatus:{completed:1},review:0,autoFixEligible:0},
 scopes:[{scope:'docs',status:'completed',findings:[],limitations:[],durationMs:13,toolCalls:[],coverage:{languages:[],method:'Test fixture'}}],
};
async function enter(page:Page){await page.goto('/');await page.getByRole('button',{name:'Open command centre'}).click();await expect(page.getByRole('heading',{name:'Command centre'})).toBeVisible();}
async function nav(page:Page,name:string){const area=['Briefing','Command','Operations','Setup'].includes(name)?'Session tools':'Workspace';await page.getByRole('navigation',{name:area,exact:true}).getByRole('button',{name,exact:true}).click();}

test('wakes, briefs, pauses, resumes and navigates to verification evidence',async({page})=>{
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text());});
 await page.addInitScript(()=>{
  let current:SpeechSynthesisUtterance|undefined;
  window.addEventListener('test-speech-end',()=>current?.onend?.({} as SpeechSynthesisEvent));
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class { constructor(public text:string){} }});
  Object.defineProperty(window,'speechSynthesis',{value:{
   getVoices:()=>[{name:'Local test voice',localService:true,lang:'en-US'}],
   cancel:()=>{current=undefined;},
   speak:(item:SpeechSynthesisUtterance)=>{current=item;item.onstart?.({} as SpeechSynthesisEvent);},
  }});
 });
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Good morning, Kush.'})).toBeVisible();
 await page.getByRole('button',{name:'Start morning briefing'}).click();
 await expect(page.getByRole('heading',{name:'Good morning, Kush.'})).toBeVisible();
 await expect(page.getByText('Good morning, Kush. I have')).toBeVisible();
 await expect(page.locator('.app')).toHaveAttribute('data-character-state','speaking');
 await page.getByRole('button',{name:'Pause briefing'}).click();
 await expect(page.getByRole('button',{name:'Play briefing',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Play briefing',exact:true}).click();
 await page.evaluate(()=>window.dispatchEvent(new Event('test-speech-end')));
 await expect(page.getByText('The audit recorded 8 findings')).toBeVisible();
 await page.getByRole('button',{name:'Mute briefing'}).click();
 await expect(page.getByRole('button',{name:'Unmute briefing'})).toBeVisible();
 await page.getByRole('button',{name:'Skip briefing'}).click();
 await expect(page.getByRole('heading',{name:'Command centre'})).toBeVisible();
 const avatar=page.locator('.avatar-render');
 const canvas=await avatar.locator('canvas').count()?await avatar.locator('canvas').elementHandle():null;
 await page.getByRole('button',{name:'Explain the editor repair'}).click();
 await expect(page.getByRole('heading',{name:'Defer the editor bundle'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Verification receipts'})).toBeVisible();
 await expect(page.getByText('Quality gate passed on demo commit b21d9f4')).toBeVisible();
 if(canvas) expect(await avatar.locator('canvas').evaluate((element,prior)=>element===prior,canvas)).toBe(true);
 expect(errors).toEqual([]);
});

test('filters findings, inspects rejection, records demo decisions and exports setup',async({page})=>{
 await enter(page);
 await nav(page,'Reports');
 await page.getByRole('combobox',{name:'Scope',exact:true}).selectOption('security');
 await expect(page.getByText('1 RESULTS')).toBeVisible();
 await page.getByRole('searchbox',{name:'Search findings'}).fill('absent');
 await expect(page.getByText('0 RESULTS')).toBeVisible();
 await page.getByRole('searchbox',{name:'Search findings'}).clear();
 await page.getByRole('button',{name:/Review export retention/}).click();
 await page.getByRole('button',{name:'Approve in demo'}).click();
 await expect(page.getByRole('region',{name:'Selected finding'}).getByText('Approved in demo',{exact:true})).toBeVisible();
 await page.getByRole('textbox',{name:'Ask ARIA'}).fill('Why did a repair fail?');
 await page.getByRole('button',{name:'Send question'}).click();
 await expect(page.getByText('Publication blocked',{exact:true})).toBeVisible();
 await nav(page,'Setup');
 await page.getByRole('checkbox',{name:'Performance'}).uncheck();
 await page.getByRole('button',{name:'Review configuration'}).click();
 await expect(page.getByRole('heading',{name:'Review session draft'})).toBeVisible();
 const downloadPromise=page.waitForEvent('download');
 await page.getByRole('button',{name:'Download draft'}).click();
 const download=await downloadPromise;
 expect(download.suggestedFilename()).toBe('nightshift-session-draft.json');
 const path=await download.path();
 expect(JSON.parse(await readFile(path!,'utf8')).scopes.performance).toEqual({enabled:false,autoFix:false});
});

test('imports recorded audit artifacts and plays recorded events without creating repairs',async({page})=>{
 await page.goto('/?mode=replay');
 await page.getByRole('button',{name:'Open command centre'}).click();
 await page.getByLabel('Audit recording').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
 await expect(page.getByRole('alert')).toContainText('Expected a valid');
 const file=process.env.NIGHTSHIFT_TEST_REPLAY_FILE;
 await page.getByLabel('Audit recording').setInputFiles(file??{name:'audit.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.getByRole('heading',{name:'Agent operations'})).toBeVisible();
 await page.getByRole('button',{name:'Replay events'}).click();
 await expect(page.locator('.replay-strip')).toContainText('Audit started');
 await expect(page.locator('.replay-strip')).toContainText('Audit artifacts written');
 await nav(page,'Reports');
 await page.getByRole('button',{name:'Verified',exact:true}).click();
 await expect(page.getByText('This audit artifact contains scope findings only.')).toBeVisible();
});

test('live describes disconnect and accepts a real-shaped artifact after retry',async({page})=>{
 let available=false;
 await page.route('**/api/nightshift/audit',route=>available?route.fulfill({json:fixture}):route.fulfill({status:503,json:{message:'Artifact unavailable for this test.'}}));
 await page.goto('/?mode=live');
 await page.getByRole('button',{name:'Open command centre'}).click();
 await expect(page.getByText('Artifact unavailable for this test.')).toBeVisible();
 await expect(page.getByText('DEMO FIXTURES')).toHaveCount(0);
 available=true;
 await page.getByRole('button',{name:'Retry connection'}).click();
 await expect(page.locator('.repo-line').getByText('Browser test repository',{exact:true})).toBeVisible();
});

test('reduced motion, keyboard labels, browser accessibility and small viewports',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await expect(page.locator('.bento-card .bento-link').first()).toHaveCSS('transition-duration','1e-06s');
 await page.getByRole('button',{name:'Open command centre'}).click();
 await expect(page.getByRole('main')).toBeFocused();
 const violations=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
 expect(violations.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});

test('original VRM survives navigation when configured',async({page})=>{
 test.skip(!process.env.NIGHTSHIFT_EXPECT_ARIA,'Set NIGHTSHIFT_EXPECT_ARIA=1 for authorized local model testing.');
 await page.goto('/');
 await expect(page.locator('[data-model-status="ready"]')).toBeVisible({timeout:35_000});
 const canvas=await page.locator('.avatar-canvas canvas').elementHandle();
 await page.getByRole('button',{name:'Open command centre'}).click();
 await nav(page,'Operations');
 expect(await page.locator('.avatar-canvas canvas').evaluate((element,prior)=>element===prior,canvas)).toBe(true);
});

test('renders the real local audit artifact and receives native speech callbacks',async({page})=>{
 test.skip(!process.env.NIGHTSHIFT_TEST_LIVE,'Set NIGHTSHIFT_TEST_LIVE=1 with an audit artifact configured.');
 await page.goto('/?mode=live');
 const response=await page.request.get('/api/nightshift/audit');
 expect(response.ok()).toBe(true);
 const audit=await response.json();
 await expect(page.locator('.desk-repo')).toContainText(audit.project);
 await page.evaluate(()=>speechSynthesis.getVoices());
 await page.waitForFunction(()=>speechSynthesis.getVoices().some(v=>v.localService&&v.lang.startsWith('en')),undefined,{timeout:10000});
 await page.getByRole('button',{name:'Start morning briefing'}).click();
 await expect(page.locator('.app')).toHaveAttribute('data-character-state','speaking',{timeout:10000});
 await expect(page.locator('.caption')).toContainText(audit.project);
 await page.getByRole('button',{name:'Skip briefing'}).click();
 await expect(page.locator('.repo-line')).toContainText(audit.project);
 await expect(page.getByText('Unverified',{exact:true})).toBeVisible();
});
test('falls back to the text HUD without WebGL',async({page})=>{
 test.skip(!process.env.NIGHTSHIFT_EXPECT_ARIA,'Run with the local model configured.');
 await page.addInitScript(()=>{
  const getContext=HTMLCanvasElement.prototype.getContext;
  Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{value:function(type:string,...args:unknown[]){
   if(type==='webgl2'||type==='webgl'||type==='experimental-webgl')return null;
   return Reflect.apply(getContext,this,[type,...args]);
  }});
 });
 await page.goto('/');
 await expect(page.getByText('3D link unavailable')).toBeVisible();
 await page.getByRole('button',{name:'Open command centre'}).click();
 await expect(page.getByRole('heading',{name:'Command centre'})).toBeVisible();
 await page.getByRole('button',{name:'Explain the editor repair'}).click();
 await expect(page.getByRole('heading',{name:'Verification receipts'})).toBeVisible();
});
test('round trips project files and requires review before exporting a release',async({page})=>{
 await page.goto('/');
 await nav(page,'Workspace');
 await page.getByRole('textbox',{name:'Repository'}).fill('studio/chronicle');
 await page.getByRole('textbox',{name:'Branch'}).fill('review/design');
 await page.getByRole('textbox',{name:'Prompt for ARIA'}).fill('Review the toolbar change and verify keyboard navigation.');
 await page.getByLabel('Attach workspace files').setInputFiles({name:'review.md',mimeType:'text/markdown',buffer:Buffer.from('Review notes')});
 await expect(page.getByText('review.md',{exact:true})).toBeVisible();
 const shared=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export share bundle'}).click();
 const workspaceFile=await (await shared).path();
 const encoded=JSON.parse(await readFile(workspaceFile!,'utf8'));
 expect(Buffer.from(encoded.attachments[0].data,'base64').toString()).toBe('Review notes');
 await page.getByRole('button',{name:'Remove review.md'}).click();
 await page.getByLabel('Open workspace bundle').setInputFiles(workspaceFile!);
 await expect(page.getByText('review.md',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Review in pipeline'}).click();
 await expect(page.getByRole('heading',{name:'Release pipeline'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Export reviewed handoff'})).toBeDisabled();
 await page.getByRole('checkbox',{name:'I reviewed the update brief and available evidence'}).check();
 const release=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export reviewed handoff'}).click();
 const releaseFile=await (await release).path();
 const output=JSON.parse(await readFile(releaseFile!,'utf8'));
 expect(output).toMatchObject({deploymentStatus:'provider-required',sourceMode:'demo',attachmentNames:['review.md'],draft:{branch:'review/design'}});
 await page.reload();
 await nav(page,'Workspace');
 await expect(page.getByRole('textbox',{name:'Branch'})).toHaveValue('review/design');
});

test('persists plugin choices into the next session draft',async({page})=>{
 await page.goto('/');
 await nav(page,'Plugins');
 await page.getByRole('switch',{name:/Performance/}).uncheck();
 await page.getByRole('button',{name:'Open session setup'}).click();
 await expect(page.getByRole('checkbox',{name:'Performance'})).not.toBeChecked();
 await page.reload();
 await nav(page,'Plugins');
 await expect(page.getByRole('switch',{name:/Performance/})).not.toBeChecked();
});
test('holds the desktop split and keeps the model when switching views',async({page})=>{
 await page.goto('/');
 const grid=page.locator('.studio-bento');
 const stage=page.locator('.studio-layout .aria');
 await expect(grid).toBeVisible();
 for(const [width,height] of [[1366,768],[1920,1080]]){
  await page.setViewportSize({width,height});
  const left=await grid.boundingBox();
  const right=await stage.boundingBox();
  expect(right!.x).toBeGreaterThan(left!.x+left!.width);
  expect(right!.width).toBeGreaterThan(left!.width);
  expect(Math.round(right!.y)).toBe(Math.round(left!.y));
  expect(right!.y+right!.height).toBeLessThan(height);
 }
 const portrait=page.getByRole('button',{name:'Portrait camera'});
 const room=page.getByRole('button',{name:'Room camera'});
 const avatar=page.locator('.avatar-render');
 if(process.env.NIGHTSHIFT_EXPECT_ARIA)await expect(avatar).toHaveAttribute('data-model-status','ready',{timeout:35000});
 const canvas=await avatar.locator('canvas').count()?await avatar.locator('canvas').elementHandle():null;
 await room.click();
 await expect(room).toHaveAttribute('aria-pressed','true');
 await expect(page.getByText('Indoor studio')).toBeVisible();
 await portrait.click();
 await expect(portrait).toHaveAttribute('aria-pressed','true');
 if(canvas)expect(await avatar.locator('canvas').evaluate((current,prior)=>current===prior,canvas)).toBe(true);
});
