/* Router, shell, search and bootstrap. */

import { store } from './store.js';
import { esc, icon, fmtDate, debounce } from './util.js';
import { topbar, footer, notFound } from './ui.js';
import * as dashboard from './views/dashboard.js';
import * as detail from './views/detail.js';
import * as compare from './views/compare.js';
import * as shortlist from './views/shortlist.js';
import * as enterprises from './views/enterprises.js';
import * as programme from './views/programme.js';
import * as profile from './views/profile.js';
import * as changes from './views/changes.js';

const app = document.getElementById('app');
const top = document.getElementById('topbar');
const foot = document.getElementById('footer');

const ROUTES = {
  challenges: { view: dashboard, active: 'challenges', title: 'Challenges' },
  challenge: { view: detail, active: 'challenges', title: 'Challenge' },
  shortlist: { view: shortlist, active: 'shortlist', title: 'Shortlist' },
  compare: { view: compare, active: 'compare', title: 'Compare' },
  enterprises: { view: enterprises, active: 'enterprises', title: 'Enterprises' },
  enterprise: { view: enterprises, active: 'enterprises', title: 'Enterprise' },
  programme: { view: programme, active: 'programme', title: 'Programme' },
  profile: { view: profile, active: 'profile', title: 'Profile' },
  changes: { view: changes, active: 'changes', title: 'Changes' },
};

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean).map(s => {
    try { return decodeURIComponent(s); } catch { return s; }
  });
  if (!segments.length) return { name: 'challenges', params: {} };
  const [name, ...rest] = segments;
  if (name === 'challenge') return { name, params: { key: rest.join('/') } };
  if (name === 'enterprise') return { name, params: { slug: rest.join('/') } };
  return { name, params: {} };
}

let currentRoute = parseRoute();
let currentActive = 'challenges';

function shellError() {
  return `<div class="app">
    <div class="card card-pad" style="max-width:760px;margin:40px auto">
      <p class="eyebrow">Startup problem</p>
      <h1 style="font-size:30px">The dashboard data did not load</h1>
      <p class="lede">${esc(store.loadError?.message || 'Unknown error')}</p>
      <div class="warning-box" style="margin:14px 0">
        <strong>Run it through the local server.</strong> The app fetches JSON with <span class="mono">fetch()</span>, which browsers block on <span class="mono">file://</span>.
        <div class="copy-row" style="margin-top:9px"><span>npm start</span></div>
        <p class="small" style="margin:8px 0 0">Then open <span class="mono">http://127.0.0.1:4173</span>. If data files are missing, run <span class="mono">npm run refresh</span>.</p>
      </div>
      <p class="small muted">Expected files: <span class="mono">data/site.json</span>, <span class="mono">data/assessments.json</span>, <span class="mono">data/programme.json</span>, <span class="mono">profile.json</span>.</p>
    </div>
  </div>`;
}

function loadingShell() {
  return `<div class="app"><div class="card card-pad" style="max-width:520px;margin:60px auto;text-align:center">
    <div class="brand-mark" style="margin:0 auto 12px">K</div>
    <h2 style="font-size:22px">Loading the decision desk…</h2>
    <p class="small muted">Reading scraped briefs, AI assessments and your profile.</p>
  </div></div>`;
}

function render({ scroll = false } = {}) {
  const active = document.activeElement;
  const focusId = active?.id || null;
  const selectionStart = active?.selectionStart ?? null;
  const selectionEnd = active?.selectionEnd ?? null;
  const scrollY = window.scrollY;

  top.innerHTML = topbar(currentActive);
  foot.innerHTML = footer();
  top.querySelector('[data-open-search]')?.addEventListener('click', openSearch);

  if (!store.ready) {
    app.innerHTML = loadingShell();
    return;
  }
  if (store.loadError) {
    app.innerHTML = shellError();
    return;
  }

  const route = ROUTES[currentRoute.name];
  if (!route) {
    app.innerHTML = `<div class="app">${notFound('Page not found', 'That route does not exist in this dashboard.')}</div>`;
    document.title = 'Not found · KAMA Decision Desk';
    return;
  }

  let html;
  try {
    html = route.view.render(currentRoute.params);
  } catch (err) {
    console.error(err);
    html = `<div class="app"><div class="card card-pad" style="max-width:700px;margin:40px auto"><h2>This page failed to render</h2><p class="small muted mono">${esc(err.message)}</p><p class="small muted">Check the browser console. Your decisions and profile are safe.</p></div></div>`;
  }
  app.innerHTML = html;
  try {
    route.view.mount?.(app, currentRoute.params);
  } catch (err) {
    console.error('Mount failed:', err);
  }

  document.title = `${route.title} · KAMA Decision Desk`;

  if (focusId) {
    const el = document.getElementById(focusId);
    if (el && typeof el.focus === 'function') {
      el.focus({ preventScroll: true });
      try {
        if (selectionStart != null && el.setSelectionRange) el.setSelectionRange(selectionStart, selectionEnd);
      } catch { /* not a text input */ }
    }
  }
  window.scrollTo(0, scroll ? 0 : scrollY);
}

function onRouteChange() {
  currentRoute = parseRoute();
  const route = ROUTES[currentRoute.name];
  currentActive = route ? route.active : '';
  closeSearch();
  render({ scroll: true });
}

/* ---------- global search ---------- */

const overlay = document.getElementById('search-overlay');
let searchResults = [];
let searchActive = 0;
let searchIndex = [];

function buildSearchIndex() {
  const idx = [];
  for (const c of store.challenges) {
    idx.push({
      kind: 'Challenge',
      title: c.title,
      subtitle: `${c.code} · ${c.enterpriseName} · ${c.tier} tier · fit ${c.fit.toFixed(0)}`,
      text: [
        c.question, c.summary, c.strongSolution,
        ...(c.sections || []).map(s => s.text),
        ...(c.risks || []).map(r => r.text),
        c.difficultyWhy, c.effortWhy, c.rewardWhy, c.competitionWhy,
        ...(c.domainTags || []), ...(c.techTags || []),
      ].join(' '),
      href: `#/challenge/${encodeURIComponent(c.key)}`,
    });
  }
  for (const e of store.enterprises) {
    idx.push({
      kind: 'Enterprise',
      title: e.name,
      subtitle: `${e.acronym} · ${e.sector} · ${e.challengeCount} challenges`,
      text: [e.tagline, ...(e.about?.paragraphs || [])].join(' '),
      href: `#/enterprise/${encodeURIComponent(e.key)}`,
    });
  }
  const p = store.programme;
  if (p) {
    for (const t of p.tracks || []) idx.push({ kind: 'Programme', title: t.name, subtitle: 'Track and constraint', text: `${t.what} ${t.bestFor} ${t.constraint}`, href: '#/programme' });
    for (const t of p.timeline || []) idx.push({ kind: 'Programme', title: t.phase, subtitle: t.when, text: t.detail, href: '#/programme' });
    for (const e of p.eligibility || []) idx.push({ kind: 'Programme', title: e.rule, subtitle: 'Eligibility', text: e.detail, href: '#/programme' });
    for (const e of p.evaluation || []) idx.push({ kind: 'Programme', title: e.track, subtitle: 'Evaluation weights', text: (e.weights || []).map(w => `${w.criterion} ${w.weight}% ${w.detail}`).join(' '), href: '#/programme' });
    for (const r of p.risksAndDiscrepancies || []) idx.push({ kind: 'Programme', title: r.title, subtitle: `Programme risk · ${r.level}`, text: r.detail, href: '#/programme' });
    for (const s of p.support || []) idx.push({ kind: 'Programme', title: 'Support', subtitle: 'What KAMA provides', text: s, href: '#/programme' });
    for (const u of p.unknowns || []) idx.push({ kind: 'Programme', title: 'Not published', subtitle: 'Gap', text: u, href: '#/programme' });
  }
  for (const f of store.site?.faq || []) idx.push({ kind: 'FAQ', title: f.question, subtitle: f.group, text: f.answer, href: '#/programme' });
  for (const key of ['home', 'how-it-works', 'faq', 'clinic', 'apply']) {
    const page = store.site?.pages?.[key];
    if (page) idx.push({ kind: 'Source page', title: page.title || key, subtitle: 'Captured public page', text: (page.headings || []).map(h => h.text).join(' '), href: '#/programme' });
  }
  searchIndex = idx;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlight(text, q) {
  const tokens = q.trim().split(/\s+/).filter(t => t.length > 1).map(escapeRegExp);
  if (!tokens.length) return esc(text);
  const splitter = new RegExp(`(${tokens.join('|')})`, 'ig');
  const tester = new RegExp(`^(${tokens.join('|')})$`, 'i');
  return String(text).split(splitter).map(part => tester.test(part) ? `<mark>${esc(part)}</mark>` : esc(part)).join('');
}

function search(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  return searchIndex.map(item => {
    const title = item.title.toLowerCase();
    const sub = item.subtitle.toLowerCase();
    const text = item.text.toLowerCase();
    if (!tokens.every(t => title.includes(t) || sub.includes(t) || text.includes(t))) return null;
    let score = 0;
    if (title === q) score += 40;
    else if (title.startsWith(q)) score += 28;
    else if (title.includes(q)) score += 20;
    if (sub.includes(q)) score += 6;
    for (const t of tokens) {
      if (title.includes(t)) score += 6;
      if (sub.includes(t)) score += 2;
      if (text.includes(t)) score += 1;
    }
    const kindOrder = { Challenge: 0, Enterprise: 1, Programme: 2, FAQ: 3, 'Source page': 4 };
    return { ...item, score, kindOrder: kindOrder[item.kind] ?? 9 };
  }).filter(Boolean).sort((a, b) => a.kindOrder - b.kindOrder || b.score - a.score || a.title.localeCompare(b.title)).slice(0, 36);
}

function renderSearchResults(query) {
  const box = overlay.querySelector('.search-results');
  if (!box) return;
  searchResults = search(query);
  searchActive = 0;
  if (!query.trim()) {
    box.innerHTML = `<div class="search-empty">Search all ${store.challenges.length} briefs, ${store.enterprises.length} enterprises, programme rules, evaluation weights, risks and ${store.site?.faq?.length || 0} FAQ answers.<br><span class="tiny">Try “one application”, “Fayda”, “credit”, “baggage”, “confidentiality”.</span></div>`;
    return;
  }
  if (!searchResults.length) {
    box.innerHTML = `<div class="search-empty">No matches for “${esc(query)}”. Try a shorter term or a tag such as <span class="mono">payments</span>.</div>`;
    return;
  }
  let html = '';
  let lastKind = null;
  searchResults.forEach((item, i) => {
    if (item.kind !== lastKind) {
      html += `<div class="search-group-label">${esc(item.kind)}</div>`;
      lastKind = item.kind;
    }
    html += `<a class="search-result ${i === 0 ? 'active' : ''}" href="${esc(item.href)}" data-result="${i}">
      <strong>${highlight(item.title, query)}</strong>
      <span>${highlight(item.subtitle, query)} · ${highlight(item.text.slice(0, 160), query)}${item.text.length > 160 ? '…' : ''}</span>
    </a>`;
  });
  box.innerHTML = html;
}

function setActive(i) {
  const items = overlay.querySelectorAll('.search-result');
  if (!items.length) return;
  searchActive = Math.max(0, Math.min(items.length - 1, i));
  items.forEach((el, idx) => el.classList.toggle('active', idx === searchActive));
  items[searchActive].scrollIntoView({ block: 'nearest' });
}

function openSearch() {
  if (!overlay) return;
  if (!searchIndex.length) buildSearchIndex();
  overlay.hidden = false;
  overlay.innerHTML = `<div class="search-panel" role="dialog" aria-modal="true" aria-label="Search the dashboard">
    <div class="search-head">
      ${icon('search', 17)}
      <input type="search" placeholder="Search challenges, enterprises, programme rules, FAQ…" aria-label="Search" autocomplete="off" spellcheck="false">
      <span class="esc">ESC</span>
    </div>
    <div class="search-results"></div>
    <div style="padding:8px 16px;border-top:1px solid var(--line-soft);display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap" class="tiny muted">
      <span>↑↓ to move · Enter to open · Esc to close</span>
      <span>${store.challenges.length} challenges · ${store.enterprises.length} enterprises · ${store.site?.faq?.length || 0} FAQ answers</span>
    </div>
  </div>`;
  const input = overlay.querySelector('input');
  renderSearchResults('');
  input.focus();
  input.addEventListener('input', () => renderSearchResults(input.value));
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(searchActive + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(searchActive - 1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const active = overlay.querySelector('.search-result.active');
      if (active) { closeSearch(); location.hash = active.getAttribute('href'); }
    } else if (e.key === 'Escape') { closeSearch(); }
  });
  overlay.onclick = e => {
    if (e.target === overlay) closeSearch();
    const result = e.target.closest('.search-result');
    if (result) { e.preventDefault(); closeSearch(); location.hash = result.getAttribute('href'); }
  };
}

function closeSearch() {
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  overlay.innerHTML = '';
}

/* ---------- boot ---------- */

document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (overlay?.hidden !== false) openSearch(); else closeSearch();
    return;
  }
  if (e.key === 'Escape') closeSearch();
  const tag = document.activeElement?.tagName;
  if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
    e.preventDefault();
    openSearch();
  }
});

window.addEventListener('hashchange', onRouteChange);

store.subscribe(() => render());
render();

store.init().then(() => {
  const r = ROUTES[currentRoute.name];
  currentActive = r ? r.active : '';
  if (currentRoute.name === 'challenge') document.title = store.getChallenge(currentRoute.params.key)?.title || 'Challenge';
  else if (currentRoute.name === 'enterprise') document.title = store.getEnterprise(currentRoute.params.slug)?.name || 'Enterprise';
  render({ scroll: false });
  /* Rebuild the search index lazily after data loads. */
  searchIndex = [];
});
