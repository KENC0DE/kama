const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless: true, args:['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('https://apply.kama.et/enterprises/ethiopian-airlines-group', { waitUntil:'networkidle', timeout:90000 });
  const data = await page.evaluate(() => {
    const norm = s => (s||'').replace(/\s+/g,' ').trim();
    const main = document.querySelector('main') || document.body;
    const h1 = document.querySelector('h1');
    const articles = [...document.querySelectorAll('article[id^="challenge-"]')];
    const ent = {
      h1: norm(h1?.innerText),
      headerText: norm(main.innerText).slice(0,1200),
      keyFacts: [...document.querySelectorAll('main p.text-2xl')].map(p=>({v:norm(p.innerText), l:norm(p.nextElementSibling?.innerText)})),
      articles: articles.map(a => ({
        id: a.id,
        header: norm(a.querySelector('p.font-mono')?.innerText),
        title: norm(a.querySelector('h3')?.innerText),
        question: norm(a.querySelector('h3 + p')?.innerText),
        summary: norm(a.querySelector('h3 + p + p')?.innerText),
        sections: [...a.querySelectorAll('details')].map(d => ({
          title: norm(d.querySelector('summary span')?.innerText),
          text: d.querySelector('.rich-content')?.innerText || '',
          html: d.querySelector('.rich-content')?.innerHTML || ''
        })),
        links: [...a.querySelectorAll('a')].map(x=>({href:x.getAttribute('href'),text:norm(x.innerText)}))
      }))
    };
    return ent;
  });
  console.log(JSON.stringify(data,null,2).slice(0,7000));
  await browser.close();
})();
