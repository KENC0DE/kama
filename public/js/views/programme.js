/* Programme essentials: rules, timeline, eligibility, evaluation, risks and FAQ. */

import { store } from '../store.js';
import { esc, icon, fmtDate, daysUntil, externalLink, sectionCard } from '../util.js';
import { pageHead, DEADLINE_ISO } from '../ui.js';

function atAGlance() {
  const items = store.programme?.atAGlance || [];
  return `<div class="stats-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
    ${items.map(x => `<div class="stat-card"><div class="k">${esc(x.label)}</div><div class="v" style="font-size:18px;letter-spacing:-.03em">${esc(x.value)}</div><div class="n">${esc(x.note || '')}</div></div>`).join('')}
  </div>`;
}

function timeline() {
  return `<div class="timeline">${(store.programme?.timeline || []).map((t, i) => `<div class="timeline-item">
    <div class="timeline-dot">${i + 1}</div>
    <div><h4>${esc(t.phase)}</h4><div class="when">${esc(t.when)}</div><p>${esc(t.detail)}</p>${t.source ? externalLink(t.source, 'Source', 'src-link') : ''}</div>
  </div>`).join('')}</div>`;
}

function tracks() {
  return `<div class="three-col">${(store.programme?.tracks || []).map(t => `<div class="card card-pad">
    <div class="card-title">${esc(t.name)}</div>
    <p class="small" style="margin:7px 0">${esc(t.what)}</p>
    <div class="small muted"><strong>Best for:</strong> ${esc(t.bestFor)}</div>
    <div class="warning-box" style="margin-top:9px"><strong>Constraint:</strong> ${esc(t.constraint)}</div>
    ${externalLink(t.source, 'Track source')}
  </div>`).join('')}</div>`;
}

function eligibility() {
  return `<div class="card card-pad" style="padding:0"><table class="challenges" style="min-width:0"><thead><tr><th style="width:150px">Rule</th><th>What it says</th></tr></thead>
    <tbody>${(store.programme?.eligibility || []).map(e => `<tr style="cursor:default"><td><strong>${esc(e.rule)}</strong></td><td>${esc(e.detail)}</td></tr>`).join('')}</tbody></table></div>`;
}

function evaluation() {
  return `<div class="three-col">${(store.programme?.evaluation || []).map(track => `<div class="card card-pad">
    <div class="card-title">${esc(track.track)}</div>
    <div style="margin-top:8px">${track.weights.map(w => `<div class="weight-row-bar"><span>${esc(w.criterion)}</span><strong class="mono">${w.weight}%</strong><div class="bar"><span style="width:${w.weight}%"></span></div></div>`).join('')}</div>
  </div>`).join('')}</div>
    <div class="warning-box" style="margin-top:10px"><strong>Final selection:</strong> 75% committee evaluation + 25% team psychometric assessment. Rubric criteria are scored 1–5. The psychometric assessment is timed, mandatory and cannot be retaken once started.</div>`;
}

function risks() {
  const risks = store.programme?.risksAndDiscrepancies || [];
  return `<div class="risk-list">${risks.map(r => `<div class="change-item"><span class="pill pill-${esc(r.level)}">${esc(r.level)}</span><div><strong>${esc(r.title)}</strong><p class="small muted" style="margin:2px 0 0">${esc(r.detail)}</p>${r.source ? externalLink(r.source, 'Source', 'src-link') : ''}</div></div>`).join('')}</div>`;
}

function faq() {
  const groups = new Map();
  for (const item of store.site?.faq || []) {
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group).push(item);
  }
  return [...groups.entries()].map(([group, items]) => `<div style="margin-bottom:14px">
    <h3 style="font-size:13px;margin-bottom:4px">${esc(group)}</h3>
    <div class="original">${items.map(item => `<details><summary>${esc(item.question)}</summary><div class="raw">${esc(item.answer)}</div></details>`).join('')}</div>
  </div>`).join('');
}

export function render() {
  const p = store.programme;
  if (!p) return `<div class="app"><div class="empty-state"><h2>Programme data missing</h2><p>Run <span class="mono">npm run analyze</span> or restore <span class="mono">data/programme.json</span>.</p></div></div>`;
  const days = daysUntil(DEADLINE_ISO);

  return `<div class="app">
    ${pageHead('Programme essentials', 'What KAMA actually asks of you', 'Distilled from the public portal on 1 Dec 2026: the timeline, eligibility, three tracks, evaluation weights, support, post-selection commitments and the places where the public pages disagree.', `<a class="btn btn-coral" href="https://apply.kama.et/apply" target="_blank" rel="noreferrer noopener">Open application ${icon('external', 12)}</a>`)}
    <div class="decision-banner">
      <div><strong>${days != null && days >= 0 ? `${days} days to the application deadline` : 'Application deadline has passed'} — 7 January 2027.</strong><p class="small muted">This deadline is application-only. Nothing needs to be built by then; selection, immersion and the pilot follow later.</p></div>
      <div class="banner-actions"><a class="btn btn-sm" href="#/challenges">Browse challenges</a></div>
    </div>
    ${atAGlance()}
    <div class="layout" style="margin-top:14px">
      <div class="detail-main">
        ${sectionCard('The short version', `<p>${esc(p.summary)}</p><div class="quote"><strong>One application.</strong> Each team may submit one application per cycle. A Track 1A application responds to one published challenge only. Choose deliberately — this dashboard exists to make that choice easier.</div>`)}
        ${sectionCard('Timeline', timeline())}
        ${sectionCard('Three routes in', tracks())}
        ${sectionCard('Eligibility', eligibility())}
        ${sectionCard('How the application works', `<div class="timeline">${(p.application?.process || []).map((s, i) => `<div class="timeline-item"><div class="timeline-dot">${i + 1}</div><div><h4>${esc(s.step)}</h4><p>${esc(s.detail)}</p></div></div>`).join('')}</div>
          <div class="warning-box" style="margin-top:10px"><strong>Venture Blueprint:</strong> ${esc(p.application?.blueprint?.publishedDetail)}</div>
          <p class="small muted" style="margin-top:8px">${esc(p.application?.blueprint?.documents)}</p>`)}
        ${sectionCard('Evaluation weights', evaluation())}
        ${sectionCard('What KAMA provides', `<ul>${(p.support || []).map(s => `<li>${esc(s)}</li>`).join('')}</ul>`)}
        ${sectionCard('After selection', `<div class="kv">
          <dt>Immersion</dt><dd>${esc(p.afterSelection?.immersion)}</dd>
          <dt>Pilot</dt><dd>${esc(p.afterSelection?.pilot)}</dd>
          <dt>Commercialisation</dt><dd>${esc(p.afterSelection?.commercialisation)}</dd>
          <dt>Outcome</dt><dd>${esc(p.afterSelection?.outcome)}</dd>
          <dt>IP</dt><dd>${esc(p.afterSelection?.ip)}</dd>
        </div>`)}
        ${sectionCard('Risks &amp; discrepancies', risks(), { headExtra: '<span class="pill pill-high">read before applying</span>' })}
        ${sectionCard('What was not captured / not published', `<ul>${(p.unknowns || []).map(u => `<li>${esc(u)}</li>`).join('')}</ul><p class="small muted">The signed-in application form (including the exact Venture Blueprint prompts S1–S7 and plan questions P1–P4) was not accessed, to avoid creating an account.</p>`)}
        ${sectionCard('FAQ', faq(), { headExtra: `<span class="tiny muted">${(store.site?.faq || []).length} answers</span>` })}
      </div>
      <aside class="detail-side">
        <div class="card card-pad">
          <div class="card-title">Decision essentials</div>
          <div class="score-line"><span>Application limit</span><strong>1 / team / cycle</strong></div>
          <div class="score-line"><span>Track 1A</span><strong>1 challenge</strong></div>
          <div class="score-line"><span>Immersion</span><strong>4 weeks, in person</strong></div>
          <div class="score-line"><span>Pilot</span><strong>12 weeks</strong></div>
          <div class="score-line"><span>Commercialisation</span><strong>3 months</strong></div>
          <div class="score-line"><span>Core programme</span><strong>~6–8 months</strong></div>
          <div class="score-line"><span>Time commitment</span><strong>20 hrs/week +</strong></div>
          <div class="score-line"><span>Fee / equity</span><strong>None</strong></div>
          <div class="score-line"><span>Language</span><strong>English</strong></div>
        </div>
        <div class="warning-box">
          <strong>Confidentiality conflict.</strong> The FAQ describes confidentiality protocols; the Terms say application materials are <em>non-confidential</em> and ask you not to submit trade secrets or source code. Treat the Terms as controlling and submit a high-level proposal.
        </div>
        <div class="card card-pad">
          <div class="card-title">What this means for a solo builder</div>
          <ul class="small muted" style="margin:6px 0 0;padding-left:16px">
            <li>You can apply solo, but at least one person must be in Addis for four weeks.</li>
            <li>One founder must be full-time for the 12-week pilot.</li>
            <li>Track 1A gives you a specific brief, enterprise data and a pilot host — usually easier than selling an open idea.</li>
            <li>The application itself can be high-level; you are not expected to have built the product.</li>
          </ul>
        </div>
        <div class="card card-pad">
          <div class="card-title">Official pages</div>
          <div class="source-list" style="margin-top:8px">
            ${externalLink('https://apply.kama.et/how-it-works', 'How it works')}
            ${externalLink('https://apply.kama.et/faq', 'FAQ')}
            ${externalLink('https://apply.kama.et/clinic', 'Application clinic')}
            ${externalLink('https://apply.kama.et/terms', 'Terms of use')}
            ${externalLink('https://apply.kama.et/privacy', 'Privacy')}
          </div>
          <p class="small muted" style="margin-top:8px">Captured ${esc(fmtDate(store.site?.meta?.scrapedAt))}. Contact: ${esc(p.meta?.contact || '')}</p>
        </div>
      </aside>
    </div>
  </div>`;
}

export function mount(root) {
  root.querySelectorAll('[data-open-search]').forEach(el => el.addEventListener('click', () => document.dispatchEvent(new CustomEvent('open-search'))));
}
