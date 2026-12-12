const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless: true, args:['--no-sandbox'] });
  const ctx = await browser.newContext({ acceptDownloads:true });
  const page = await ctx.newPage();
  await page.goto('https://apply.kama.et/enterprises/ethiopian-airlines-group', { waitUntil:'networkidle', timeout:90000 });
  const btn = page.getByRole('button', { name: /View Challenge Brief/i }).first();
  console.log('count', await page.getByRole('button', { name: /View Challenge Brief/i }).count());
  const dlPromise = page.waitForEvent('download', {timeout:20000}).catch(e=>null);
  await page.getByRole('button', { name: /View Challenge Brief/i }).first().click();
  const dl = await dlPromise;
  console.log('download', dl ? dl.suggestedFilename() : 'none');
  await page.waitForTimeout(3000);
  console.log('popup/new text?', (await page.evaluate(()=>document.body.innerText)).slice(-1500));
  if (dl) await dl.saveAs('scrape/test-brief.pdf');
  await page.screenshot({path:'scrape/after-pdf.png', fullPage:false});
  await browser.close();
})();
