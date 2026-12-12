/* Enterprise index and overview pages. */

import { store } from '../store.js';
import { esc, icon, tierPill, decisionPill, tagChips, fmtDate, externalLink, emptyState } from '../util.js';
import { pageHead, notFound, priorityScore, fitPill, rowActions } from '../ui.js';

function enterpriseCard(ent) {
  const top = ent.challengesFull.slice().sort((a, b) => b.priority - a.priority)[0];
  return `<article class="enterprise-card">
    <div class="ent-top"><div><div class="acronym">${esc(ent.acronym)} · ${esc(ent.sector)}</div><h3><a href="#/enterprise/${encodeURIComponent(ent.key)}">${esc(ent.name)}</a></h3></div><span class="pill pill-muted">${ent.challengeCount} challenge${ent.challengeCount === 1 ? '' : 's'}</span></div>
    <p class="tagline">${esc(ent.tagline || '')}</p>
    <div class="fact-grid">${(ent.keyFacts || []).slice(0, 4).map(f => `<div class="fact"><b>${esc(f.value)}</b><span>${esc(f.label)}</span></div>`).join('')}</div>
    ${top ? `<div class="small muted">Top challenge: <strong>${esc(top.title)}</strong> · ${top.tier} tier · ${top.fit.toFixed(0)} fit</div>` : ''}
    <div class="ent-actions">
      <a class="btn btn-sm" href="#/enterprise/${encodeURIComponent(ent.key)}">Overview</a>
      <a class="btn btn-ghost btn-sm" href="#/challenges">Challenges</a>
      ${top ? `<a class="btn btn-ghost btn-sm" href="#/challenge/${encodeURIComponent(top.key)}">Top brief</a>` : ''}
    </div>
  </article>`;
}

export function render({ slug } = {}) {
  if (!slug) {
    const s = store.stats();
    return `<div class="app">
      ${pageHead('Enterprises', 'The eight partners behind the challenges', 'State-owned or state-linked enterprises spanning aviation, power, development banking, agriculture, manufacturing, digital identity, tourism and security printing. Each overview is scraped from the public enterprise page.')}
      <div class="stats-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="stat-card"><div class="k">Partners</div><div class="v">${store.enterprises.length}</div><div class="n">Public enterprise pages captured</div></div>
        <div class="stat-card"><div class="k">Challenges</div><div class="v">${s.total}</div><div class="n">All Track 1A briefs</div></div>
        <div class="stat-card"><div class="k">Best average fit</div><div class="v">${Math.max(...store.enterprises.map(e => e.avgFit)).toFixed(0)}</div><div class="n">${esc(store.enterprises.slice().sort((a, b) => b.avgFit - a.avgFit)[0]?.acronym || '')}</div></div>
      </div>
      <div class="enterprise-grid">${store.enterprises.map(enterpriseCard).join('')}</div>
    </div>`;
  }

  const ent = store.getEnterprise(slug);
  if (!ent) return `<div class="app">${notFound('Enterprise not found', 'It may have been renamed or removed in the latest scrape.')}</div>`;
  const list = ent.challengesFull.slice().sort((a, b) => b.fit - a.fit);
  return `<div class="app">
    <div class="detail-hero">
      <div class="crumbs"><a href="#/enterprises">Enterprises</a> <span>/</span> <span>${esc(ent.acronym)}</span></div>
      <p class="eyebrow">${esc(ent.sector)}</p>
      <h1>${esc(ent.name)}</h1>
      <p class="q">${esc(ent.tagline || '')}</p>
      <div class="detail-meta">${(ent.keyFacts || []).slice(0, 6).map(f => `<span class="pill pill-tag">${esc(f.value)} ${esc(f.label.toLowerCase())}</span>`).join('')}</div>
      <div class="detail-actions">
        ${externalLink(ent.sourceUrl, 'Enterprise page on KAMA', 'btn btn-ghost')}
        ${externalLink(ent.website, 'Corporate website', 'btn btn-ghost')}
        <a class="btn btn-ghost" href="#/challenges">All challenges</a>
      </div>
    </div>
    <div class="detail-grid">
      <div class="detail-main">
        <section class="section-card">
          <div class="head"><h2>About the enterprise</h2><span class="tiny muted">Public page</span></div>
          <div class="body">${(ent.about?.paragraphs || []).filter(p => p && p !== 'About').map(p => `<p>${esc(p)}</p>`).join('') || '<p class="muted">No about text captured.</p>'}</div>
        </section>
        <section class="section-card">
          <div class="head"><h2>Challenges from ${esc(ent.acronym)}</h2><span class="tiny muted">${list.length} brief${list.length === 1 ? '' : 's'}</span></div>
          <div class="body" style="padding:0">
            ${list.map((c, i) => `<div style="padding:14px 18px;border-bottom:${i === list.length - 1 ? '0' : '1px solid var(--line-soft)'};display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center">
              <div>
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${tierPill(c.tier)} <a href="#/challenge/${encodeURIComponent(c.key)}" style="font-weight:700;font-size:14px">${esc(c.title)}</a> ${decisionPill(c.decision)}</div>
                <p class="small muted" style="margin:4px 0 0">${esc(c.question)}</p>
                <div style="margin-top:6px">${tagChips([...(c.domainTags || []), ...(c.techTags || [])], 5)}</div>
              </div>
              <div style="text-align:right">
                ${priorityScore(c.priority)}
                <div style="margin-top:4px">${fitPill(c.fit)}</div>
              </div>
            </div>`).join('')}
          </div>
        </section>
      </div>
      <aside class="detail-side">
        <div class="card card-pad">
          <div class="card-title">At a glance</div>
          <div class="score-line"><span>Challenges published</span><strong>${list.length}</strong></div>
          <div class="score-line"><span>Average fit</span><strong>${ent.avgFit.toFixed(1)}</strong></div>
          <div class="score-line"><span>Top priority</span><strong>${ent.topPriority.toFixed(1)}</strong></div>
          <div class="score-line"><span>Shortlisted</span><strong>${list.filter(c => c.decision === 'shortlisted').length}</strong></div>
          <div class="score-line"><span>Applying</span><strong>${list.filter(c => c.decision === 'applying').length}</strong></div>
        </div>
        <div class="card card-pad">
          <div class="card-title">How to read this partner</div>
          <p class="small muted" style="margin:6px 0 0">The public briefs list the data, sites, sandboxes and counterparts the enterprise is offering for a pilot. Check each challenge’s “Resources &amp; Enterprise Support” section before assuming access.</p>
        </div>
        <div class="card card-pad">
          <div class="card-title">Captured</div>
          <p class="small muted" style="margin:6px 0 0">${esc(fmtDate(store.site?.meta?.scrapedAt))}<br><a href="${esc(ent.sourceUrl)}" target="_blank" rel="noreferrer noopener">Source page ${icon('external', 11)}</a></p>
        </div>
      </aside>
    </div>
  </div>`;
}

export function mount(root) {
  root.querySelectorAll('[data-open-search]').forEach(el => el.addEventListener('click', () => document.dispatchEvent(new CustomEvent('open-search'))));
}
