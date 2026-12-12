const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless: true, args:['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('request', r => { if (!r.url().includes('_next/static')) console.log('REQ', r.method(), r.resourceType(), r.url()); });
  page.on('response', async r => {
    const ct = r.headers()['content-type']||'';
    if (ct.includes('json')) console.log('JSON', r.status(), r.url());
  });
  await page.goto('https://apply.kama.et/', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2000);
  console.log('TITLE', await page.title());
  console.log('URL', page.url());
  await browser.close();
})();
