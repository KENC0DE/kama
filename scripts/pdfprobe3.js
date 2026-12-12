const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless: true, args:['--no-sandbox'] });
  const ctx = await browser.newContext({ acceptDownloads:true });
  const page = await ctx.newPage();
  await page.goto('https://apply.kama.et/enterprises/ethiopian-airlines-group', { waitUntil:'networkidle', timeout:90000 });
  await page.getByRole('button', { name: /View Challenge Brief/i }).first().click();
  await page.waitForTimeout(3000);
  console.log(await page.evaluate(()=>{
    const out=[];
    document.querySelectorAll('iframe,embed,object').forEach(e=>out.push({tag:e.tagName,src:e.src,type:e.type}));
    document.querySelectorAll('a[href^="blob:"],a[download]').forEach(e=>out.push({a:e.href,download:e.download,text:e.innerText}));
    return {out, blobCount: performance.getEntriesByType('resource').filter(r=>r.name.startsWith('blob:')).map(r=>r.name)};
  }));
  console.log('iframes', page.frames().map(f=>f.url()));
  await browser.close();
})();
