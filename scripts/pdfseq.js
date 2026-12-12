const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless: true, args:['--no-sandbox'] });
  const ctx = await browser.newContext({acceptDownloads:true});
  const page = await ctx.newPage();
  await page.goto('https://apply.kama.et/enterprises/ethiopian-airlines-group', {waitUntil:'domcontentloaded', timeout:60000});
  await page.waitForSelector('article[id^="challenge-"]'); await page.waitForTimeout(2500);
  for (let i=0;i<3;i++) {
    const btns = page.getByRole('button', {name:/View Challenge Brief/i});
    console.log('i',i,'count',await btns.count());
    await btns.nth(i).click();
    await page.waitForTimeout(1000);
    const src = await page.evaluate(()=>document.querySelector('iframe[src*="/api/media"]')?.src);
    console.log('src', src?.slice(0,180));
    console.log('close btns', await page.getByRole('button').evaluateAll(bs=>bs.map(b=>b.getAttribute('aria-label')||b.innerText).filter(Boolean).slice(-10)));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    console.log('iframes after esc', await page.evaluate(()=>document.querySelectorAll('iframe').length));
    if (await page.evaluate(()=>document.querySelectorAll('iframe').length)) {
      // click x
      const x = page.locator('button[aria-label="Close"]').last();
      if (await x.count()) await x.click();
      await page.waitForTimeout(300);
    }
  }
  await browser.close();
})();
