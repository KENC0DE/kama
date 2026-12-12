const { chromium } = require('playwright-core');
const slugs = ['ethiopian-airlines-group','ethiopian-electric-utility','development-bank-of-ethiopia','ethiopian-agricultural-business-corporation','ethio-engineering-group','faydaverse-digital-solutions-enterprise','ethiopian-tourist-trading-enterprise','toppan-security-ethiopia'];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless: true, args:['--no-sandbox'] });
  const page = await browser.newPage();
  let total=0;
  for (const slug of slugs) {
    await page.goto('https://apply.kama.et/enterprises/'+slug, { waitUntil:'networkidle', timeout:90000 });
    await page.waitForTimeout(600);
    const d = await page.evaluate(() => ({
      name: document.querySelector('h1')?.innerText,
      count: document.querySelectorAll('article[id^="challenge-"]').length,
      titles: [...document.querySelectorAll('article[id^="challenge-"] h3')].map(x=>x.innerText)
    }));
    total += d.count;
    console.log(slug, '|', d.name, '|', d.count);
    d.titles.forEach(t=>console.log('   -',t));
  }
  console.log('TOTAL', total);
  await browser.close();
})();
