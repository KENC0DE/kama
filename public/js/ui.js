/* Persistent chrome and shared visual components. */

import { store } from './store.js';
import {
  esc, icon, tierPill, decisionPill, clamp, round1, fmtDateTime, daysUntil, plural,
} from './util.js';
import { fitBand, normaliseWeights } from './scoring.js';

export const DEADLINE_ISO = '2027-01-07T23:59:59+03:00';

const NAV = [
  { href: '#/challenges', label: 'Challenges', key: 'challenges', count: () => store.challenges.length },
  { href: '#/shortlist', label: 'Shortlist', key: 'shortlist', count: () => store.counts().shortlisted },
  { href: '#/compare', label: 'Compare', key: 'compare', count: () => store.state.compare.length },
  { href: '#/enterprises', label: 'Enterprises', key: 'enterprises', count: () => store.enterprises.length },
  { href: '#/programme', label: 'Programme', key: 'programme' },
  { href: '#/changes', label: 'Changes', key: 'changes' },
  { href: '#/profile', label: 'Profile', key: 'profile' },
];

export function topbar(active) {
  const days = daysUntil(DEADLINE_ISO);
  const deadline = days == null
    ? ''
    : days >= 0
      ? `<div class="deadline-pill"><small>Applications close</small><strong>7 Jan 2027 · <span class="days">${days}d left</span></strong></div>`
      : `<div class="deadline-pill"><small>Applications</small><strong class="days">Closed</strong></div>`;

  return `<div class="topbar-inner">
    <a class="brand" href="#/">
      <span class="brand-mark" aria-hidden="true">K</span>
      <span class="brand-text"><strong>KAMA Decision Desk</strong><span>Local challenge dashboard</span></span>
    </a>
    <nav class="topnav" aria-label="Main">
      ${NAV.map(n => {
        const count = n.count ? n.count() : null;
        return `<a class="navlink ${active === n.key ? 'active' : ''}" href="${n.href}">${n.label}${count != null ? `<span class="count">${count}</span>` : ''}</a>`;
      }).join('')}
    </nav>
    <div class="top-actions">
      ${deadline}
      <button class="search-trigger" type="button" data-open-search aria-label="Search everything">
        ${icon('search', 14)}<span>Search</span><kbd>⌘K</kbd>
      </button>
    </div>
  </div>`;
}

export function footer() {
  const scraped = store.site?.meta?.scrapedAt;
  const generated = store.assessments?.meta?.generatedAt;
  return `<div class="footer-inner">
    <div>
      <strong>KAMA Decision Desk</strong> · Local, personal decision aid — not an official KAMA product.<br>
      Scraped ${esc(fmtDateTime(scraped))} · assessments ${esc(fmtDateTime(generated))} · ${plural(store.challenges.length, 'challenge')} / ${plural(store.enterprises.length, 'enterprise')}.
    </div>
    <div>
      <strong>Scores are AI-assessed</strong>, not KAMA scores. The original brief and programme rules remain authoritative.<br>
      Data: <span class="mono">data/site.json</span> · notes/decisions: <span class="mono">state.json</span> · profile: <span class="mono">profile.json</span><br>
      ${store.changes?.generatedAt ? `Last change check: ${esc(fmtDateTime(store.changes.generatedAt))}. ` : ''}
      <a href="https://apply.kama.et/terms" target="_blank" rel="noreferrer noopener">Terms</a> prohibit automated extraction from the portal; this is a local personal archive. Verify before relying on it.
    </div>
  </div>`;
}

export function decisionBanner({ compact = false } = {}) {
  const stats = store.stats();
  const applying = store.applying();
  let cls = '', title = '', body = '', actions = '';

  if (applying.length > 1) {
    cls = 'warn';
    title = `${applying.length} challenges marked “Applying” — the programme allows one application per team.`;
    body = `A Track 1A application responds to one challenge. Choose one to apply to; keep the others shortlisted. ${applying.map(c => esc(c.title)).join(' · ')}`;
    actions = `<a class="btn btn-coral btn-sm" href="#/shortlist">Fix in shortlist</a>`;
  } else if (applying.length === 1) {
    title = `Application plan: ${esc(applying[0].title)}`;
    body = `${esc(applying[0].enterpriseName)} · priority ${applying[0].priority.toFixed(1)} · fit ${applying[0].fit.toFixed(1)}. Save notes and answer the Venture Blueprint; the deadline is application-only.`;
    actions = `<a class="btn btn-sm" href="#/challenge/${encodeURIComponent(applying[0].key)}">Open plan</a>`;
  } else if (stats.shortlisted > 0) {
    title = `${plural(stats.shortlisted, 'challenge')} shortlisted — choose one to apply to.`;
    body = `The programme allows one application per team per cycle. Shortlist widely, then mark exactly one as “Applying”.`;
    actions = `<a class="btn btn-sm" href="#/shortlist">Review shortlist</a>`;
  } else {
    title = 'Start with fit: shortlist a few, then pick one application.';
    body = 'The programme allows one application per team per cycle. A Track 1A application responds to one challenge only.';
    actions = `<a class="btn btn-sm btn-ghost" href="#/challenges">Browse challenges</a>`;
  }

  return `<div class="decision-banner ${cls}">
    <div><strong>${title}</strong><p class="small muted">${body}</p></div>
    <div class="banner-actions">${actions}</div>
  </div>`;
}

export function fitPill(fit) {
  const band = fitBand(fit);
  return `<span class="pill ${band.cls}" title="Fit for your profile: ${fit.toFixed(1)} / 100">${band.label} ${fit.toFixed(0)}</span>`;
}

export function fitMeter(fit) {
  return `<div class="meter"><span style="width:${clamp(fit, 0, 100)}%"></span></div>`;
}

export function priorityScore(score) {
  return `<span class="score"><span class="score-num">${round1(score).toFixed(1)}</span><span class="score-bar ${score >= 75 ? 'high' : score >= 60 ? 'mid' : 'low'}"><span style="width:${clamp(score, 0, 100)}%"></span></span></span>`;
}

export function weightEditor({ id = 'weights' } = {}) {
  const w = normaliseWeights(store.state.settings.weights);
  const rows = [
    ['reward', 'Reward', w.reward],
    ['effort', 'Ease', w.effort],
    ['difficulty', 'Simplicity', w.difficulty],
    ['competition', 'Openness', w.competition],
  ];
  return `<div class="weights" id="${id}">
    ${rows.map(([key, label, value]) => `<div class="weight-row">
      <label for="w-${id}-${key}">${label}</label>
      <input id="w-${id}-${key}" type="range" min="0" max="100" step="5" value="${value}" data-weight="${key}" aria-label="${label} weight">
      <output data-weight-value="${key}">${Math.round(value)}</output>
    </div>`).join('')}
    <div class="small muted" style="margin-top:3px">Weights are normalised; tiers stay fixed at S≥75, A≥68, B≥60.</div>
    <button class="btn btn-ghost btn-sm" type="button" data-reset-weights>Reset 50 / 20 / 20 / 10</button>
  </div>`;
}

export function bindWeightControls(root, { onReset } = {}) {
  root.querySelectorAll('[data-weight]').forEach(input => {
    input.addEventListener('input', () => {
      const out = root.querySelector(`[data-weight-value="${input.dataset.weight}"]`);
      if (out) out.textContent = input.value;
    });
    input.addEventListener('change', () => {
      const weights = {};
      root.querySelectorAll('[data-weight]').forEach(i => { weights[i.dataset.weight] = Number(i.value); });
      store.setWeights(weights);
    });
  });
  root.querySelector('[data-reset-weights]')?.addEventListener('click', () => {
    if (onReset) onReset();
    else store.resetWeights();
  });
}

export function formulaCard() {
  const w = normaliseWeights(store.state.settings.weights);
  const sorted = store.challenges.slice().sort((a, b) => b.priority - a.priority);
  const top = sorted[0];
  return `<div class="formula">
    <strong>priority =</strong> 100 × (${Math.round(w.reward)}·reward/5 + ${Math.round(w.effort)}·(6−effort)/5 + ${Math.round(w.difficulty)}·(6−difficulty)/5 + ${Math.round(w.competition)}·(6−competition)/5) ÷ ${Math.round(w.reward + w.effort + w.difficulty + w.competition)}<br>
    <strong>tiers</strong> S≥75 · A≥68 · B≥60 · C&lt;60${top ? `<br><strong>current top</strong> ${esc(top.title)} · ${top.priority.toFixed(1)}` : ''}
  </div>`;
}

export function assessmentLegend() {
  return `<div class="small muted">AI-assessed 1–5. Reward: higher is better. Effort, difficulty and competition: higher is harder/more crowded. Drag the weights to re-rank.</div>`;
}

export function fitBreakdownRows(fitDetail) {
  const b = fitDetail.breakdown;
  const rows = [
    ['Tech tags', b.skills, '45%'],
    ['Domain interest', b.domain, '25%'],
    ['Capacity', b.capacity, '18%'],
    ['Solo fit', b.solo, '12%'],
  ];
  return `<div class="fit-reasons">${rows.map(([label, value, weight]) => `<div class="fit-reason">
    <span style="min-width:96px"><b>${label}</b> <span class="tiny muted">${weight}</span></span>
    <span class="score-bar" style="flex:1"><span style="width:${clamp(value, 0, 100)}%"></span></span>
    <span class="mono tiny">${Math.round(value)}</span>
  </div>`).join('')}</div>`;
}

export function requirementLine(assessment) {
  const req = assessment?.requirements;
  if (!req) return '';
  const items = [...(req.paragraphs || []), ...(req.bullets || [])].filter(Boolean).slice(0, 5);
  return items.map(x => `<p>${esc(x)}</p>`).join('');
}

export function rowActions(c) {
  const compared = store.state.compare.includes(c.key);
  return `<div class="row-actions" onclick="event.stopPropagation()">
    <button class="icon-btn" type="button" data-compare="${esc(c.key)}" title="${compared ? 'Remove from compare' : 'Add to compare'}" aria-label="${compared ? 'Remove from compare' : 'Add to compare'}" style="${compared ? 'border-color:var(--mint-dark);color:var(--mint-dark)' : ''}">${icon('compare', 14)}</button>
    <button class="icon-btn" type="button" data-shortlist="${esc(c.key)}" title="${c.decision === 'shortlisted' ? 'Remove from shortlist' : 'Shortlist'}" aria-label="Toggle shortlist" style="${c.decision === 'shortlisted' ? 'border-color:var(--mint-dark);color:var(--mint-dark)' : ''}">${icon('star', 14)}</button>
  </div>`;
}

export function emptyAction(label, href) {
  return `<a class="btn btn-coral" href="${href}">${esc(label)}</a>`;
}

export function tagSelect(challenges, fields = ['domainTags', 'techTags'], selected = 'all', label = 'Domain / tech') {
  const fieldList = Array.isArray(fields) ? fields : [fields];
  const counts = new Map();
  for (const c of challenges) {
    for (const field of fieldList) {
      for (const t of c[field] || []) counts.set(t, (counts.get(t) || 0) + 1);
    }
  }
  const tags = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return `<div class="field"><label for="filter-tag">${label}</label><select class="select select-sm" id="filter-tag" data-filter="tag">
    <option value="all">All tags</option>
    ${tags.map(([t, n]) => `<option value="${esc(t)}" ${selected === t ? 'selected' : ''}>${esc(t.replace(/-/g, ' '))} (${n})</option>`).join('')}
  </select></div>`;
}

export function pageHead(eyebrow, title, lede = '', actions = '') {
  return `<div class="page-head">
    <div>${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h1>${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ''}</div>
    ${actions ? `<div class="banner-actions">${actions}</div>` : ''}
  </div>`;
}

export function notFound(title, body) {
  return `<div class="card card-pad" style="max-width:620px;margin:40px auto;text-align:center">
    <h1 style="font-size:28px">${esc(title)}</h1>
    <p class="muted">${esc(body)}</p>
    <a class="btn btn-coral" href="#/challenges">Back to challenges</a>
  </div>`;
}

export { decisionPill, tierPill };
