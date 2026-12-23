import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
const dir=process.env.NIGHTSHIFT_SCREENSHOT_DIR??'screenshots';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({
 channel:process.env.NIGHTSHIFT_CHROME_CHANNEL||undefined,
 args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try{
 for(const [width,height] of [[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  await page.goto(process.env.NIGHTSHIFT_TEST_URL??'http://127.0.0.1:5173');
  await page.locator('.brand').waitFor();
  if(process.env.NIGHTSHIFT_EXPECT_ARIA)await page.locator('[data-model-status=ready]').waitFor({timeout:45000});
  const snap=async name=>{
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:`${dir}/${width}-${name}.png`,fullPage:true});
  };
  const nav=label=>page.getByRole('navigation',{name:['Briefing','Command','Operations','Setup'].includes(label)?'Session tools':'Workspace',exact:true}).getByRole('button',{name:label,exact:true}).click();
  await snap('01-studio');
  await page.getByRole('button',{name:'Start morning briefing'}).click();
  await page.getByRole('button',{name:'Pause briefing'}).click();
  await snap('02-briefing');
  await nav('Command');await snap('03-command');
  await nav('Operations');await snap('04-operations');
  await nav('Reports');await page.getByRole('heading',{name:'Reports centre'}).waitFor();await snap('05-reports');
  await page.getByRole('button',{name:/Defer the editor bundle/}).click();await page.getByRole('heading',{name:'Verification receipts'}).waitFor();await snap('06-repair');
  await nav('Setup');await page.getByRole('heading',{name:'Session setup'}).waitFor();await snap('07-setup');
  await nav('Workspace');await page.getByRole('heading',{name:'Prepare a repo update'}).waitFor();await snap('08-workspace');
  await nav('Pipeline');await page.getByRole('heading',{name:'Release pipeline'}).waitFor();await snap('09-pipeline');
  await nav('Plugins');await page.getByRole('heading',{name:'Audit plugins'}).waitFor();await snap('10-plugins');
  await page.close();
 }
}finally{await browser.close();}
