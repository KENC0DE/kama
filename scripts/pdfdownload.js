const { chromium } = require('playwright-core');
const fs = require('fs');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless: true, args:['--no-sandbox'] });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('https://apply.kama.et/enterprises/ethiopian-airlines-group', {waitUntil:'networkidle', timeout:60000});
  await page.getByRole('button', {name:/View Challenge Brief/i}).first().click();
  await page.waitForTimeout(1000);
  const src=await page.evaluate(()=>document.querySelector('iframe[src*="/api/media"]')?.src);
  const res=await ctx.request.get(src);
  console.log(res.status(), res.headers()['content-type'], (await res.body()).length);
  fs.writeFileSync('scrape/test-dl.pdf', await res.body());
  await browser.close();
})();
