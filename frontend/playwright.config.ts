import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir:'tests',timeout:45_000,workers:1,
 use:{
  baseURL:process.env.NIGHTSHIFT_TEST_URL??'http://127.0.0.1:5173',
  channel:process.env.NIGHTSHIFT_CHROME_CHANNEL||undefined,
  viewport:{width:1366,height:768},
  launchOptions:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']},
 },
 webServer:process.env.NIGHTSHIFT_TEST_URL?undefined:{command:'npm run dev',url:'http://127.0.0.1:5173',reuseExistingServer:true},
 reporter:'list',
});
