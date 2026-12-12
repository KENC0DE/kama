const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless: true, args:['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport:{width:1400,height:1000} });
  const page = await ctx.newPage();
  page.on('response', async r => { const ct=r.headers()['content-type']||''; if (ct.includes('json')) console.log('JSON',r.status(),r.url()); });
  await page.goto('https://apply.kama.et/apply', { waitUntil:'networkidle', timeout:90000 });
  await page.waitForTimeout(3000);
  console.log('URL', page.url());
  const txt = await page.evaluate(() => document.body.innerText);
  console.log(txt.slice(0,6000));
  console.log('FIELDS', await page.evaluate(() => Array.from(document.querySelectorAll('input,select,textarea,button')).map(e => ({tag:e.tagName,type:e.type,name:e.name,placeholder:e.placeholder,text:(e.innerText||'').slice(0,80)}))));
  await page.screenshot({path:'scrape/apply.png', fullPage:true});
  await browser.close();
})();
