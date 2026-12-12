const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless: true, args:['--no-sandbox'] });
  const ctx = await browser.newContext({ acceptDownloads:true });
  const page = await ctx.newPage();
  page.on('request', r=>{ if(!r.url().includes('_next/static') && !r.url().includes('.')) console.log('REQ',r.resourceType(),r.url().slice(0,150)); });
  await page.goto('https://apply.kama.et/enterprises/ethiopian-airlines-group', { waitUntil:'networkidle', timeout:90000 });
  await page.getByRole('button', { name: /View Challenge Brief/i }).first().click();
  await page.waitForTimeout(2500);
  console.log('buttons:', await page.getByRole('button').allInnerTexts());
  const dlPromise = page.waitForEvent('download', {timeout:30000}).catch(e=>null);
  await page.getByRole('button', { name: /Download PDF/i }).click();
  const dl = await dlPromise;
  console.log('download', dl ? dl.suggestedFilename() : 'none');
  if (dl) await dl.saveAs('scrape/test-brief2.pdf');
  await page.waitForTimeout(2000);
  await browser.close();
})();
