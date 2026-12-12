import { chromium } from 'playwright-core';
const browser = await chromium.launch({executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless:true, args:['--no-sandbox']});
const page = await browser.newPage();
await page.goto('https://apply.kama.et/enterprises/ethiopian-electric-utility', {waitUntil:'domcontentloaded'});
await page.waitForTimeout(2000);
console.log(await page.evaluate(()=>[...document.querySelectorAll('article[id^="challenge-"]')].map(a=>({
 id:a.id,
 title:a.querySelector('h3')?.innerText,
 buttons:[...a.querySelectorAll('button')].map(b=>b.innerText),
 links:[...a.querySelectorAll('a')].map(x=>x.getAttribute('href'))
}))));
const btn=page.getByRole('button',{name:/View Challenge Brief/i}).first();
console.log('btn count',await btn.count());
await btn.click();
await page.waitForTimeout(4000);
console.log('iframes',await page.evaluate(()=>[...document.querySelectorAll('iframe')].map(f=>f.src.slice(0,120))));
console.log('body tail', (await page.evaluate(()=>document.body.innerText)).slice(-800));
await browser.close();
