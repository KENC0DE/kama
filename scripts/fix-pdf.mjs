import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const browser = await chromium.launch({executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless:true, args:['--no-sandbox']});
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto('https://apply.kama.et/enterprises/ethiopian-electric-utility', {waitUntil:'domcontentloaded'});
await page.waitForSelector('article[id^="challenge-"]');
await page.waitForTimeout(2500);
const arts = await page.locator('article[id^="challenge-"]').evaluateAll(as => as.map(a=>({id:a.id,text:a.innerText.slice(0,200)})));
console.log(arts);
for (let i=0;i<await page.locator('article[id^="challenge-"]').count();i++){
  const art=page.locator('article[id^="challenge-"]').nth(i);
  console.log('click',i, await art.getByRole('button',{name:/View Challenge Brief/i}).count());
  await art.getByRole('button',{name:/View Challenge Brief/i}).click();
  await page.waitForTimeout(1800);
  const src=await page.evaluate(()=>document.querySelector('iframe[src*="/api/media"]')?.src);
  console.log('src',!!src);
  if(src){
    const res=await ctx.request.get(src);
    console.log(res.status(),(await res.body()).length);
    const fname = i===0?'01-find-where-a-line-has-failed.pdf':'02-know-every-transformer-s-load.pdf';
    await fs.writeFile('data/pdfs/'+fname, await res.body());
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
}
await browser.close();
