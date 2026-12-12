#!/usr/bin/env node
/**
 * KAMA Ethiopia application portal crawler.
 *
 * Uses headless Chromium (Playwright) because the portal is a Next.js app.
 * All programme content is server-rendered, so we extract the rendered DOM.
 * PDF challenge briefs are generated behind a modal and fetched through the
 * portal's signed /api/media route.
 *
 * Politeness: one browser, sequential navigation, ~900 ms between pages,
 * no parallel PDF downloads.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const RAW = path.join(DATA, 'raw');
const PDFS = path.join(DATA, 'pdfs');
const CACHE = path.join(ROOT, '.cache');
const BASE = 'https://apply.kama.et';
const DELAY_MS = Number(process.env.KAMA_DELAY_MS || 900);

/** Find a Chromium binary: explicit override, Playwright cache, then system. */
async function resolveChrome() {
  const candidates = [];
  if (process.env.KAMA_CHROME) candidates.push(process.env.KAMA_CHROME);

  const pwRoot = path.join(process.env.HOME || '', '.cache/ms-playwright');
  try {
    const entries = await fs.readdir(pwRoot);
    for (const entry of entries.filter(e => e.startsWith('chromium-')).sort().reverse()) {
      candidates.push(
        path.join(pwRoot, entry, 'chrome-linux64', 'chrome'),
        path.join(pwRoot, entry, 'chrome-linux', 'chrome'),
      );
    }
  } catch { /* no Playwright cache */ }

  candidates.push(
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  );

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      await fs.access(candidate, fsSync.constants.X_OK);
      return candidate;
    } catch { /* try next */ }
  }
  throw new Error('No Chromium found. Set KAMA_CHROME=/path/to/chrome or install Chromium.');
}

const ENTERPRISE_PAGES = [
  'ethiopian-airlines-group',
  'ethiopian-electric-utility',
  'development-bank-of-ethiopia',
  'ethiopian-agricultural-business-corporation',
  'ethio-engineering-group',
  'faydaverse-digital-solutions-enterprise',
  'ethiopian-tourist-trading-enterprise',
  'toppan-security-ethiopia',
];

const PROGRAMME_PAGES = [
  { key: 'home', url: '/' },
  { key: 'enterprises', url: '/enterprises' },
  { key: 'how-it-works', url: '/how-it-works' },
  { key: 'faq', url: '/faq' },
  { key: 'clinic', url: '/clinic' },
  { key: 'apply', url: '/apply' },
  { key: 'terms', url: '/terms' },
  { key: 'privacy', url: '/privacy' },
  { key: 'signin', url: '/signin' },
  { key: 'sign-up', url: '/sign-up' },
];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
const clean = s => (s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
const slugify = s => s.toLowerCase().normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(value, null, 2) + '\n');
}

async function main() {
  const startedAt = new Date();
  await fs.mkdir(DATA, { recursive: true });
  await fs.mkdir(RAW, { recursive: true });
  await fs.mkdir(PDFS, { recursive: true });
  await fs.mkdir(CACHE, { recursive: true });

  let previous = null;
  try { previous = JSON.parse(await fs.readFile(path.join(DATA, 'site.json'), 'utf8')); } catch {}
  const previousChallenges = new Map((previous?.challenges || []).map(c => [c.key, c]));

  const CHROME = await resolveChrome();
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 KAMA-local-research/1.0',
    locale: 'en-GB',
  });
  const page = await context.newPage();
  const network = [];
  const issues = [];

  page.on('response', async res => {
    const req = res.request();
    const url = res.url();
    if (url.includes('/_next/static/') || url.includes('/_next/image')) return;
    const headers = res.headers();
    const contentType = headers['content-type'] || '';
    const entry = {
      url,
      method: req.method(),
      resourceType: req.resourceType(),
      status: res.status(),
      contentType,
    };
    if (contentType.includes('json') && url.startsWith(BASE)) {
      try {
        const body = await res.text();
        if (body.length < 200_000) entry.body = JSON.parse(body);
      } catch {}
    }
    network.push(entry);
  });

  async function acceptCookies() {
    const btn = page.getByRole('button', { name: /Accept Cookies/i }).first();
    if (await btn.count().catch(() => 0)) {
      await btn.click().catch(() => {});
      await sleep(250);
    }
  }

  async function gotoWithFallback(url, cacheKey) {
    try {
      await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 75_000 });
      await page.waitForTimeout(1800);
      await acceptCookies();
      return { cached: false };
    } catch (err) {
      issues.push({ page: url, issue: 'live fetch failed: ' + err.message.split('\n')[0] });
      const cachedFile = path.join(CACHE, cacheKey + '.html');
      try {
        const html = await fs.readFile(cachedFile, 'utf8');
        await page.setContent(html, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(300);
        issues.push({ page: url, issue: 'used cached HTML fallback' });
        return { cached: true };
      } catch {
        throw err;
      }
    }
  }

  async function extractPage() {
    return page.evaluate(() => {
      const clean = s => (s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      const main = document.querySelector('main') || document.body;
      const textOf = el => clean(el?.innerText || '');
      const fullTextOf = el => clean(el?.textContent || '');
      const headings = [...main.querySelectorAll('h1,h2,h3')].map(h => ({
        level: h.tagName.toLowerCase(),
        text: clean(h.innerText || h.textContent),
      })).filter(h => h.text);
      const allLinks = [...main.querySelectorAll('a[href]')].map(a => ({
        href: a.getAttribute('href'),
        text: clean(a.innerText),
      }));
      const details = [...main.querySelectorAll('details')].map(d => ({
        title: clean(d.querySelector('summary span')?.innerText || d.querySelector('summary')?.innerText),
        text: clean(d.querySelector('.rich-content')?.textContent || d.querySelector('summary')?.nextElementSibling?.textContent || ''),
      }));
      return {
        title: document.title,
        h1: clean(main.querySelector('h1')?.innerText),
        headings,
        visibleText: textOf(main),
        fullText: fullTextOf(main),
        links: allLinks,
        details,
      };
    });
  }

  // ---------- programme pages ----------
  const pages = {};
  for (const spec of PROGRAMME_PAGES) {
    process.stderr.write(`• page ${spec.key}\n`);
    try {
      await gotoWithFallback(spec.url, spec.key);
      if (spec.key === 'apply') {
        // Visit both pathway tabs and capture their text.
        for (const label of ['1A · Respond to a challenge', '1B · Propose an innovation']) {
          const tab = page.getByRole('button', { name: new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }).first();
          if (await tab.count().catch(() => 0)) {
            await tab.click().catch(() => {});
            await page.waitForTimeout(400);
          }
        }
      }
      const extracted = await extractPage();
      const html = await page.content();
      await fs.writeFile(path.join(RAW, `page-${spec.key}.html`), html);
      await fs.writeFile(path.join(CACHE, `${spec.key}.html`), html);
      pages[spec.key] = {
        key: spec.key,
        url: BASE + spec.url,
        capturedAt: new Date().toISOString(),
        ...extracted,
        contentHash: sha(extracted.fullText),
      };
      delete pages[spec.key].links;
      pages[spec.key].links = extracted.links;
      // pull legal PDF links
      if (spec.key === 'terms' || spec.key === 'privacy') {
        const pdfLink = extracted.links.find(l => l.href && l.href.toLowerCase().endsWith('.pdf'));
        if (pdfLink) pages[spec.key].pdf = await fetchPdf(BASE + pdfLink.href, `legal-${spec.key}.pdf`);
      }
    } catch (err) {
      issues.push({ page: spec.url, issue: err.message.split('\n')[0] });
      console.error(`  FAILED ${spec.url}: ${err.message.split('\n')[0]}`);
    }
    await sleep(DELAY_MS);
  }

  async function fetchPdf(url, filename) {
    try {
      const res = await context.request.get(url, { timeout: 60_000 });
      if (!res.ok()) throw new Error('HTTP ' + res.status());
      const body = await res.body();
      if (body.slice(0, 4).toString() !== '%PDF') throw new Error('not a PDF');
      const rel = path.join('pdfs', filename);
      await fs.writeFile(path.join(DATA, rel), body);
      return { path: rel, bytes: body.length, source: url };
    } catch (err) {
      issues.push({ pdf: url.split('?')[0], issue: err.message });
      return null;
    }
  }

  // ---------- enterprise + challenge pages ----------
  const enterprises = [];
  const challenges = [];

  for (const slug of ENTERPRISE_PAGES) {
    const url = `/enterprises/${slug}`;
    process.stderr.write(`• enterprise ${slug}\n`);
    try {
      await gotoWithFallback(url, `enterprise-${slug}`);
      await page.waitForSelector('h1', { timeout: 20_000 });
      const meta = await page.evaluate(() => {
        const clean = s => (s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
        const main = document.querySelector('main') || document.body;
        const h1 = main.querySelector('h1');
        const header = h1?.parentElement;
        const kicker = clean(header?.querySelector('p')?.textContent || '');
        const tagline = clean(h1?.nextElementSibling?.textContent || '');
        const website = [...main.querySelectorAll('a[href^="http"]')].find(a => /View Enterprise Website/i.test(a.innerText))?.href || null;
        const aboutSection = [...main.querySelectorAll('section')].find(s => /Strategic Mandate/i.test(s.innerText) || /^About/i.test(s.querySelector('p')?.innerText || ''));
        const about = aboutSection ? {
          heading: clean(aboutSection.querySelector('h2')?.innerText),
          paragraphs: [...aboutSection.querySelectorAll('p')].map(p => clean(p.textContent)).filter(Boolean),
        } : { heading: '', paragraphs: [] };
        const facts = [...main.querySelectorAll('p.text-2xl')].map(p => ({
          value: clean(p.textContent),
          label: clean(p.nextElementSibling?.textContent),
        })).filter(f => f.value && f.label);
        return {
          name: clean(h1?.innerText),
          kicker,
          sector: kicker.includes('·') ? clean(kicker.split('·').slice(1).join('·')) : '',
          acronym: clean(kicker.split('·')[0] || ''),
          tagline,
          website,
          about,
          keyFacts: facts,
          pageText: clean(main.innerText),
        };
      });

      const articleCount = await page.locator('article[id^="challenge-"]').count();
      const articles = await page.evaluate(() => {
        const clean = s => (s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
        function sectionBlocks(root) {
          const paras = [], bullets = [], headings = [], lines = [];
          const push = (line, kind) => {
            lines.push((kind === 'bullet' ? '• ' : '') + line);
            if (kind === 'bullet') bullets.push(line);
            else if (kind === 'heading') headings.push(line);
            else paras.push(line);
          };
          const children = [...(root?.children || [])];
          for (const el of children) {
            const tag = el.tagName;
            if (tag === 'UL' || tag === 'OL') {
              for (const li of el.querySelectorAll(':scope > li')) {
                const t = clean(li.textContent);
                if (t) push(t, 'bullet');
              }
            } else if (/^H[2-5]$/.test(tag)) {
              const t = clean(el.textContent);
              if (t) push(t, 'heading');
            } else {
              // Handle <br>-separated lines (the site uses this for bullet lists).
              const html = el.innerHTML || '';
              const split = html.split(/<br\s*\/?>/i).map(part => {
                const tmp = document.createElement('div');
                tmp.innerHTML = part;
                return clean(tmp.textContent);
              }).filter(Boolean);
              for (const line of split) {
                if (/^[•\-–]\s+/.test(line)) push(line.replace(/^[•\-–]\s+/, ''), 'bullet');
                else push(line, 'text');
              }
            }
          }
          return { paragraphs: paras, bullets, headings, text: lines.join('\n') };
        }
        return [...document.querySelectorAll('article[id^="challenge-"]')].map(article => {
          const id = article.id.replace(/^challenge-/, '');
          const header = clean(article.querySelector('p.font-mono')?.textContent);
          const parts = header.split('·').map(s => s.trim());
          const title = clean(article.querySelector('h3')?.textContent);
          const question = clean(article.querySelector('h3 + p')?.textContent);
          const summary = clean(article.querySelector('h3 + p + p')?.textContent);
          const sections = [...article.querySelectorAll('details')].map(d => {
            const title = clean(d.querySelector('summary span')?.textContent);
            const body = d.querySelector('.rich-content');
            return { title, ...sectionBlocks(body), html: body?.innerHTML || '' };
          });
          const applyHref = article.querySelector('a[href*="statementId="]')?.getAttribute('href') || null;
          const hasPdfButton = [...article.querySelectorAll('button')].some(b => /View Challenge Brief/i.test(b.textContent || ''));
          const textParts = [
            header, title, question, summary,
            ...sections.map(s => `## ${s.title}\n${s.text}`),
          ].filter(Boolean);
          return {
            sourceId: id,
            code: parts[0] || '',
            number: (parts[1] || '').replace(/^0+/, '') || parts[1] || '',
            title,
            question,
            summary,
            sections,
            applyHref,
            hasPdfButton,
            originalText: textParts.join('\n\n'),
            articleText: clean(article.textContent),
          };
        });
      });

      const enterpriseKey = slug;
      const entChallenges = [];
      for (let i = 0; i < articles.length; i++) {
        const a = articles[i];
        const key = `${enterpriseKey}:${slugify(a.title)}`;
        const contentHash = sha(JSON.stringify({ title: a.title, question: a.question, summary: a.summary, sections: a.sections.map(s => ({ title: s.title, html: s.html })) }));
        const filename = `${String(i + 1).padStart(2, '0')}-${slugify(a.title)}.pdf`;
        let pdf = null;
        const old = previousChallenges.get(key);
        if (old?.pdf?.path && old.contentHash === contentHash) {
          // Reuse the archived PDF when the brief has not changed.
          try {
            await fs.access(path.join(DATA, old.pdf.path));
            pdf = old.pdf;
          } catch {}
        }
        if (!pdf && a.hasPdfButton) {
          try {
            const art = page.locator(`article#challenge-${a.sourceId}`);
            const pdfBtn = art.getByRole('button', { name: /View Challenge Brief/i });
            if (await pdfBtn.count()) {
              await pdfBtn.click();
              await page.waitForSelector('iframe[src*="/api/media"]', { timeout: 12_000 });
              const src = await page.locator('iframe[src*="/api/media"]').first().getAttribute('src');
              if (src) {
                pdf = await fetchPdf(new URL(src, BASE).href, filename);
                if (pdf) pdf.filename = filename;
              }
              await page.keyboard.press('Escape');
              await page.waitForTimeout(300);
            }
          } catch (err) {
            issues.push({ challenge: key, issue: 'PDF capture failed: ' + err.message.split('\n')[0] });
          }
        }
        const pdfUnavailable = !a.hasPdfButton;
        const challenge = {
          key,
          id: a.sourceId,
          enterpriseKey,
          enterpriseSlug: slug,
          enterpriseName: meta.name,
          code: a.code,
          number: a.number,
          title: a.title,
          question: a.question,
          summary: a.summary,
          sections: a.sections,
          applyHref: a.applyHref ? new URL(a.applyHref, BASE).href : null,
          sourceUrl: `${BASE}/enterprises/${slug}#challenge-${a.sourceId}`,
          pdf: pdf ? { ...pdf, filename } : null,
          pdfUnavailable,
          contentHash,
          originalText: a.originalText,
          articleText: a.articleText,
          capturedAt: new Date().toISOString(),
        };
        challenges.push(challenge);
        entChallenges.push({ key, title: a.title, question: a.question, sourceId: a.sourceId, number: a.number });
      }

      const html = await page.content();
      await fs.writeFile(path.join(RAW, `enterprise-${slug}.html`), html);
      await fs.writeFile(path.join(CACHE, `enterprise-${slug}.html`), html);

      enterprises.push({
        key: enterpriseKey,
        slug,
        name: meta.name,
        acronym: meta.acronym,
        sector: meta.sector,
        tagline: meta.tagline,
        website: meta.website,
        about: meta.about,
        keyFacts: meta.keyFacts,
        sourceUrl: `${BASE}${url}`,
        challengeCount: articles.length,
        challenges: entChallenges,
        pageText: meta.pageText,
        contentHash: sha(JSON.stringify({ name: meta.name, tagline: meta.tagline, about: meta.about, keyFacts: meta.keyFacts, challenges: entChallenges })),
        capturedAt: new Date().toISOString(),
      });
      if (articleCount !== articles.length) {
        issues.push({ enterprise: slug, issue: `article locator count ${articleCount} vs extracted ${articles.length}` });
      }
    } catch (err) {
      issues.push({ enterprise: slug, issue: err.message.split('\n')[0] });
      console.error(`  FAILED ${slug}: ${err.message.split('\n')[0]}`);
    }
    await sleep(DELAY_MS);
  }

  // ---------- structured extras ----------
  let faq = [];
  try {
    await gotoWithFallback('/faq', 'faq');
    faq = await page.evaluate(() => {
      const clean = s => (s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      const out = [];
      let group = '';
      const main = document.querySelector('main') || document.body;
      for (const el of main.querySelectorAll('h2, details')) {
        if (el.tagName === 'H2') group = clean(el.textContent);
        else {
          const q = clean(el.querySelector('summary span')?.textContent || el.querySelector('summary')?.textContent);
          const a = clean(el.querySelector('.rich-content')?.textContent);
          if (q && a) out.push({ group, question: q, answer: a });
        }
      }
      return out;
    });
  } catch (err) {
    issues.push({ page: '/faq', issue: 'FAQ structured extraction failed: ' + err.message.split('\n')[0] });
  }

  let evaluation = [];
  try {
    await gotoWithFallback('/clinic', 'clinic');
    evaluation = await page.evaluate(() => {
      const clean = s => (s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      const cards = [...document.querySelectorAll('main h3')].filter(h => /^Track \d/.test(clean(h.textContent)));
      return cards.map(h => ({
        track: clean(h.textContent),
        criteria: [...h.parentElement.querySelectorAll('details')].map(d => ({
          name: clean(d.querySelector('summary span')?.textContent),
          weight: clean(d.querySelector('summary .font-mono')?.textContent),
          description: clean(d.querySelector('p')?.textContent),
        })),
      }));
    });
  } catch (err) {
    issues.push({ page: '/clinic', issue: 'evaluation criteria extraction failed: ' + err.message.split('\n')[0] });
  }

  // ---------- verification ----------
  const countsFromSite = {};
  try {
    const applyText = pages.apply?.fullText || '';
    const homeText = pages.home?.fullText || '';
    const m1 = applyText.match(/(\d+)\s+active problem statements across\s+(\d+)\s+partner enterprises/i);
    if (m1) { countsFromSite.challenges = Number(m1[1]); countsFromSite.enterprises = Number(m1[2]); }
    const m2 = homeText.match(/(\d+)\s+partner enterprises/i);
    const m3 = homeText.match(/(\d+)\s+real challenges/i);
    if (m2) countsFromSite.enterprisesHome = Number(m2[1]);
    if (m3) countsFromSite.challengesHome = Number(m3[1]);
  } catch {}
  const uniqueIds = new Set(challenges.map(c => c.id));
  if (uniqueIds.size !== challenges.length) issues.push({ issue: 'duplicate challenge IDs detected' });
  for (const c of challenges) {
    if (!c.title || !c.summary || !c.sections.length) issues.push({ challenge: c.key, issue: 'missing core fields' });
    if (!c.pdf && !c.pdfUnavailable) issues.push({ challenge: c.key, issue: 'PDF brief not archived' });
  }
  for (const e of enterprises) {
    if (e.challengeCount !== e.challenges.length) issues.push({ enterprise: e.key, issue: 'challenge count mismatch' });
  }
  const expectedChallenges = countsFromSite.challenges || countsFromSite.challengesHome || null;
  const expectedEnterprises = countsFromSite.enterprises || countsFromSite.enterprisesHome || null;
  const verification = {
    expected: { enterprises: expectedEnterprises, challenges: expectedChallenges },
    captured: { enterprises: enterprises.length, challenges: challenges.length, uniqueChallengeIds: uniqueIds.size, pdfs: challenges.filter(c => c.pdf).length, pdfUnavailableOnSite: challenges.filter(c => c.pdfUnavailable).map(c => ({ key: c.key, title: c.title, enterprise: c.enterpriseName })), faqItems: faq.length },
    countsFromSite,
    ok: (!expectedEnterprises || enterprises.length === expectedEnterprises) && (!expectedChallenges || challenges.length === expectedChallenges),
    issues,
  };

  await writeJson(path.join(DATA, 'site.json'), {
    meta: {
      scrapedAt: new Date().toISOString(),
      startedAt: startedAt.toISOString(),
      baseUrl: BASE,
      source: 'Public pages of apply.kama.et (Next.js server-rendered HTML + client-generated PDF briefs)',
      programName: 'KAMA Ethiopia — Cohort 1 (2026/27)',
      applicationDeadline: '2027-01-07',
      browser: CHROME,
      networkNote: 'No public JSON API exposes enterprise/challenge records. Network inspection found only /api/auth/get-session and signed /api/media PDF responses; challenge content is delivered in server-rendered HTML/RSC.',
    },
    verification,
    counts: { enterprises: enterprises.length, challenges: challenges.length, pdfs: challenges.filter(c => c.pdf).length },
    enterprises,
    challenges,
    pages,
    faq,
    evaluation,
    network,
  });

  // ---------- change detection against previous snapshot ----------
  const changes = buildChanges(previous, { enterprises, challenges, pages, faq, evaluation });
  await writeJson(path.join(DATA, 'changes.json'), changes);

  await browser.close();
  console.log(`\nCaptured ${enterprises.length} enterprises, ${challenges.length} challenges, ${challenges.filter(c => c.pdf).length} PDF briefs.`);
  console.log(`Verification: ${verification.ok ? 'OK' : 'MISMATCH'} — expected ${expectedEnterprises ?? '?'} enterprises / ${expectedChallenges ?? '?'} challenges.`);
  if (issues.length) console.log(`Issues: ${issues.length} (see data/site.json verification.issues)`);
  console.log('Wrote data/site.json and data/changes.json');
}

function buildChanges(prev, next) {
  const out = {
    generatedAt: new Date().toISOString(),
    previousScrapedAt: prev?.meta?.scrapedAt || null,
    firstRun: !prev,
    summary: {},
    challenges: { added: [], removed: [], changed: [] },
    enterprises: { added: [], removed: [], changed: [] },
    programmePages: [],
    faqChanged: false,
    evaluationChanged: false,
  };
  if (!prev) {
    out.summary = { note: 'First capture — no earlier snapshot to compare.' };
    return out;
  }
  const prevCh = new Map((prev.challenges || []).map(c => [c.key, c]));
  const nextCh = new Map(next.challenges.map(c => [c.key, c]));
  for (const [key, c] of nextCh) {
    const old = prevCh.get(key);
    if (!old) out.challenges.added.push({ key, title: c.title, enterprise: c.enterpriseName });
    else if (old.contentHash !== c.contentHash) {
      const fields = [];
      if (old.title !== c.title) fields.push('title');
      if (old.question !== c.question) fields.push('question');
      if (old.summary !== c.summary) fields.push('summary');
      if (JSON.stringify(old.sections) !== JSON.stringify(c.sections)) fields.push('brief');
      if (old.pdf?.filename !== c.pdf?.filename) fields.push('pdf');
      out.challenges.changed.push({ key, title: c.title, enterprise: c.enterpriseName, fields });
    }
  }
  for (const [key, c] of prevCh) if (!nextCh.has(key)) out.challenges.removed.push({ key, title: c.title, enterprise: c.enterpriseName });
  const prevEnt = new Map((prev.enterprises || []).map(e => [e.key, e]));
  const nextEnt = new Map(next.enterprises.map(e => [e.key, e]));
  for (const [key, e] of nextEnt) {
    const old = prevEnt.get(key);
    if (!old) out.enterprises.added.push({ key, name: e.name });
    else if (old.contentHash !== e.contentHash) out.enterprises.changed.push({ key, name: e.name });
  }
  for (const [key, e] of prevEnt) if (!nextEnt.has(key)) out.enterprises.removed.push({ key, name: e.name });
  for (const [key, p] of Object.entries(next.pages || {})) {
    const old = prev.pages?.[key];
    if (old && old.contentHash !== p.contentHash) out.programmePages.push({ key, title: p.title, url: p.url });
  }
  out.faqChanged = JSON.stringify(prev.faq || []) !== JSON.stringify(next.faq || []);
  out.evaluationChanged = JSON.stringify(prev.evaluation || []) !== JSON.stringify(next.evaluation || []);
  const total = out.challenges.added.length + out.challenges.removed.length + out.challenges.changed.length +
    out.enterprises.added.length + out.enterprises.removed.length + out.enterprises.changed.length +
    out.programmePages.length + (out.faqChanged ? 1 : 0) + (out.evaluationChanged ? 1 : 0);
  out.summary = {
    total,
    note: total === 0 ? 'No content changes detected since the previous capture.' : 'Content changed since the previous capture.',
    addedChallenges: out.challenges.added.length,
    removedChallenges: out.challenges.removed.length,
    changedChallenges: out.challenges.changed.length,
    programmePagesChanged: out.programmePages.length,
  };
  return out;
}

main().catch(err => { console.error(err); process.exit(1); });
