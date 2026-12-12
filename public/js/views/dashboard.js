/* Dashboard + challenge index: stats, filters, sortable table and card views. */

import { store } from '../store.js';
import {
  esc, fmtDate, daysUntil, icon, tierPill, decisionPill, tagChips,
  dots, emptyState, statCard,
} from '../util.js';
import { sortRows } from '../scoring.js';
import {
  pageHead, decisionBanner, weightEditor, bindWeightControls, formulaCard, assessmentLegend,
  rowActions, tagSelect, DEADLINE_ISO, priorityScore, fitPill, emptyAction,
} from '../ui.js';

const SORT_OPTIONS = [
  ['priority', 'Priority'],
  ['fit', 'Fit for me'],
  ['reward', 'Reward'],
  ['effort', 'Effort'],
  ['difficulty', 'Difficulty'],
  ['competition', 'Competition'],
  ['decision', 'Decision'],
  ['title', 'Title'],
  ['enterprise', 'Enterprise'],
];

function matches(c, f) {
  if (f.enterprise !== 'all' && c.enterpriseKey !== f.enterprise) return false;
  if (f.tier !== 'all' && c.tier !== f.tier) return false;
  if (f.decision !== 'all' && c.decision !== f.decision) return false;
  if (f.tag && f.tag !== 'all' && !(c.domainTags || []).includes(f.tag) && !(c.techTags || []).includes(f.tag)) return false;
  if (Number(f.minFit) > 0 && c.fit < Number(f.minFit)) return false;
  const q = (f.search || '').trim().toLowerCase();
  if (q) {
    const hay = [c.title, c.question, c.summary, c.enterpriseName, c.code, ...(c.domainTags || []), ...(c.techTags || []), c.strongSolution]
      .join(' ').toLowerCase();
    if (!q.split(/\s+/).every(part => hay.includes(part))) return false;
  }
  return true;
}

function filteredChallenges() {
  const f = store.state.settings.filters;
  return store.challenges.filter(c => matches(c, f));
}

function statsStrip() {
  const s = store.stats();
  return `<div class="stats-grid">
    ${statCard('Challenges', s.total, `${s.enterprises} enterprises`, '')}
    ${statCard('S-tier by priority', s.sTier, 'AI-assessed; use your weights', '')}
    ${statCard('Shortlisted', s.shortlisted, 'Aim for 3–5 before choosing', s.shortlisted ? 'good' : '')}
    ${statCard('Applying', s.applying, s.applying > 1 ? 'One application only — fix this' : 'One per team per cycle', s.applying > 1 ? 'warn' : s.applying ? 'good' : '')}
    ${statCard('Average fit', s.avgFit.toFixed(1), 'Across all 21 challenges', '')}
    ${statCard('Best fit', s.topFit.toFixed(1), 'Recomputed from profile.json', 'good')}
  </div>`;
}

function hero() {
  const s = store.stats();
  const days = daysUntil(DEADLINE_ISO);
  return `<section class="hero">
    <p class="eyebrow">KAMA Ethiopia · Cohort 1 · AI-assisted decision desk</p>
    <h1>Eight enterprises. ${s.total} challenges. <em>One application.</em></h1>
    <p class="lede">A local, offline-friendly read of every published KAMA challenge — scored for difficulty, effort, reward and competition, then re-scored against your own skills and time. The briefs are scraped; the judgements are AI-assessed and clearly labelled.</p>
    <div class="hero-actions">
      <a class="btn btn-mint" href="#/shortlist">Review shortlist (${s.shortlisted})</a>
      <a class="btn btn-light" href="#/programme">Programme rules &amp; timeline</a>
      <button class="btn btn-light" type="button" data-open-search>${icon('search', 13)} Search everything</button>
    </div>
    <div class="hero-stats">
      <div class="hero-stat"><strong>${s.total}</strong><span>Published challenges</span></div>
      <div class="hero-stat"><strong>${s.enterprises}</strong><span>Enterprise partners</span></div>
      <div class="hero-stat"><strong>${days == null ? '—' : (days >= 0 ? days : 0)}</strong><span>${days != null && days < 0 ? 'Applications closed' : 'Days to deadline'}</span></div>
      <div class="hero-stat"><strong>${s.topFit.toFixed(0)}</strong><span>Best profile fit</span></div>
      <div class="hero-stat"><strong>1</strong><span>Application allowed</span></div>
    </div>
  </section>`;
}

function toolbar(rows) {
  const f = store.state.settings.filters;
  const s = store.state.settings;
  const enterprises = store.enterprises;
  const active = f.search || f.enterprise !== 'all' || f.tier !== 'all' || f.decision !== 'all' || (f.tag && f.tag !== 'all') || Number(f.minFit) > 0;
  return `<div class="toolbar">
    <div class="field" style="flex:1 1 240px;min-width:180px">
      <label for="filter-search">Search</label>
      <input class="input" id="filter-search" type="search" placeholder="Title, problem, tag, enterprise…" value="${esc(f.search)}" data-search autocomplete="off">
    </div>
    <div class="field">
      <label for="filter-enterprise">Enterprise</label>
      <select class="select select-sm" id="filter-enterprise" data-filter="enterprise">
        <option value="all">All enterprises</option>
        ${enterprises.map(e => `<option value="${esc(e.key)}" ${f.enterprise === e.key ? 'selected' : ''}>${esc(e.acronym || e.name)} — ${esc(e.name)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label for="filter-tier">Tier</label>
      <select class="select" id="filter-tier" data-filter="tier" style="max-width:100px">
        ${['all', 'S', 'A', 'B', 'C'].map(t => `<option value="${t}" ${f.tier === t ? 'selected' : ''}>${t === 'all' ? 'All tiers' : `Tier ${t}`}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label for="filter-decision">Decision</label>
      <select class="select select-sm" id="filter-decision" data-filter="decision">
        ${[['all', 'All decisions'], ['undecided', 'Undecided'], ['shortlisted', 'Shortlisted'], ['applying', 'Applying'], ['skipped', 'Skipped']].map(([v, l]) => `<option value="${v}" ${f.decision === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
    </div>
    ${tagSelect(store.challenges, ['domainTags', 'techTags'], f.tag)}
    <div class="field">
      <label for="filter-fit">Min fit <span class="mono" data-fit-label>${Number(f.minFit) || 0}</span></label>
      <input id="filter-fit" type="range" min="0" max="90" step="5" value="${Number(f.minFit) || 0}" data-minfit style="width:110px;accent-color:var(--coral)">
    </div>
    <div class="field">
      <label for="filter-sort">Sort</label>
      <select class="select" id="filter-sort" data-sort-select style="max-width:125px">
        ${SORT_OPTIONS.map(([v, l]) => `<option value="${v}" ${s.sort === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
    </div>
    <button class="icon-btn" type="button" data-direction title="Toggle sort direction" aria-label="Toggle sort direction">${s.direction === 'desc' ? '↓' : '↑'}</button>
    <div class="seg" role="group" aria-label="View">
      <button type="button" data-view="table" class="${s.view === 'table' ? 'active' : ''}" title="Table view">${icon('list', 13)}</button>
      <button type="button" data-view="cards" class="${s.view === 'cards' ? 'active' : ''}" title="Card view">${icon('grid', 13)}</button>
    </div>
    <span class="spacer"></span>
    <span class="count">${rows.length} / ${store.challenges.length}</span>
    ${active ? `<button class="btn btn-ghost btn-sm" type="button" data-clear-filters>Clear</button>` : ''}
  </div>`;
}

function tableHead() {
  const s = store.state.settings;
  const cols = [
    ['title', 'Challenge', ''],
    ['enterprise', 'Enterprise', ''],
    ['priority', 'Priority', ''],
    ['fit', 'Fit', ''],
    ['reward', 'Reward', ''],
    ['effort', 'Effort', ''],
    ['difficulty', 'Difficulty', ''],
    ['competition', 'Competition', ''],
    ['solo', 'Solo', ''],
    ['decision', 'Decision', ''],
  ];
  return `<thead><tr>
    <th style="width:40px">#</th>
    ${cols.map(([key, label]) => `<th><button type="button" data-sort="${key}">${label}${s.sort === key ? `<span class="arrow">${s.direction === 'desc' ? '▼' : '▲'}</span>` : ''}</button></th>`).join('')}
    <th style="width:78px">Actions</th>
  </tr></thead>`;
}

function tableRow(c, i) {
  return `<tr data-open="${esc(c.key)}" tabindex="0">
    <td class="mono tiny muted">${i + 1}</td>
    <td>
      <div class="challenge-title">${esc(c.title)} ${c.needsReview ? '<span class="pill pill-medium">review</span>' : ''}</div>
      <div class="challenge-sub" title="${esc(c.question)}">${esc(c.question)}</div>
    </td>
    <td class="ent"><strong>${esc(c.code)}</strong>${esc(c.enterpriseName)}</td>
    <td>${tierPill(c.tier)} ${priorityScore(c.priority)}</td>
    <td><div class="fit-chip">${fitPill(c.fit)}</div></td>
    <td class="num">${c.reward}<small>/5</small></td>
    <td class="num">${c.effort}<small>/5</small></td>
    <td class="num">${c.difficulty}<small>/5</small></td>
    <td class="num">${c.competition}<small>/5</small></td>
    <td>${dots(c.soloFriendly)}</td>
    <td>${decisionPill(c.decision)}</td>
    <td>${rowActions(c)}</td>
  </tr>`;
}

function tableView(rows) {
  if (!rows.length) return emptyState('No challenges match these filters', 'Try clearing the search, lowering the minimum fit, or choosing another enterprise.', '<button class="btn btn-coral" type="button" data-clear-filters>Clear filters</button>');
  return `<div class="table-wrap"><table class="challenges">
    ${tableHead()}<tbody>${rows.map(tableRow).join('')}</tbody>
  </table></div>`;
}

function cardView(rows) {
  if (!rows.length) return emptyState('No challenges match these filters', 'Try clearing the search, lowering the minimum fit, or choosing another enterprise.', '<button class="btn btn-coral" type="button" data-clear-filters>Clear filters</button>');
  return `<div class="cards-grid">
    ${rows.map(c => `<article class="challenge-card" data-open="${esc(c.key)}" tabindex="0">
      <div class="cc-top">
        <div><div class="cc-ent">${esc(c.code)} · ${esc(c.enterpriseName)}</div><h3>${esc(c.title)}</h3></div>
        <div class="right">${tierPill(c.tier)}<div class="tiny mono" style="margin-top:3px">${c.priority.toFixed(1)}</div></div>
      </div>
      <p class="cc-q">${esc(c.question)}</p>
      ${tagChips([...(c.domainTags || []), ...(c.techTags || [])], 4)}
      <div class="cc-bottom">
        <span class="fit-chip">${fitPill(c.fit)}</span>
        <span class="tiny muted">R ${c.reward} · E ${c.effort} · D ${c.difficulty} · C ${c.competition}</span>
        ${decisionPill(c.decision)}
      </div>
    </article>`).join('')}
  </div>`;
}

function rail() {
  const topFit = store.challenges.filter(c => c.decision !== 'skipped').sort((a, b) => b.fit - a.fit).slice(0, 5);
  const changes = store.changes;
  const changed = changes?.summary?.total || 0;
  return `<aside class="rail">
    <div class="card">
      <div class="card-head"><div><div class="card-title">Priority formula</div><div class="card-sub">Your weights, live</div></div></div>
      <div class="card-body">${weightEditor({ id: 'dash' })}${formulaCard()}</div>
    </div>
    <div class="card">
      <div class="card-head"><div><div class="card-title">Top fit for your profile</div><div class="card-sub">${store.profile?.name || 'Profile'}</div></div><a class="src-link" href="#/profile">Edit</a></div>
      <div class="card-body">
        <div class="fit-reasons">
          ${topFit.map((c, i) => `<a class="fit-reason" href="#/challenge/${encodeURIComponent(c.key)}" style="text-decoration:none"><span class="mono tiny muted">${i + 1}</span><span style="flex:1"><b>${esc(c.title)}</b><br><span class="tiny">${esc(c.code)} · ${Math.round(c.fit)} fit · ${c.tier} tier</span></span></a>`).join('')}
        </div>
        ${store.profileMissing ? '<p class="warning-box" style="margin-top:9px">No profile loaded. Run <span class="mono">npm start</span> and edit <span class="mono">profile.json</span>.</p>' : ''}
      </div>
    </div>
    <div class="card">
      <div class="card-body">
        <div class="card-title">Decision rule</div>
        <p class="small muted" style="margin:6px 0 8px">One application per team per cycle. Track 1A responds to <strong>one</strong> challenge. Shortlist broadly, then mark one “Applying”.</p>
        <a class="btn btn-ghost btn-sm" href="#/shortlist">Open shortlist</a>
      </div>
    </div>
    <div class="card">
      <div class="card-body">
        <div class="card-title">Change watch</div>
        <p class="small muted" style="margin:6px 0 8px">${changes ? (changed ? `${changed} change${changed === 1 ? '' : 's'} in the last refresh (${esc(fmtDate(changes.generatedAt))}).` : `No brief changes in the last refresh (${esc(fmtDate(changes.generatedAt))}).`) : 'No change report yet.'}</p>
        <a class="btn btn-ghost btn-sm" href="#/changes">View changes</a>
      </div>
    </div>
  </aside>`;
}

export function render() {
  const f = store.state.settings.filters;
  const rows = sortRows(filteredChallenges(), store.state.settings.sort, store.state.settings.direction);
  return `<div class="app">
    ${hero()}
    ${decisionBanner()}
    ${statsStrip()}
    <div class="layout">
      <section class="card">
        ${toolbar(rows)}
        ${store.state.settings.view === 'cards' ? cardView(rows) : tableView(rows)}
      </section>
      ${rail()}
    </div>
    <p class="small muted" style="margin-top:16px">${assessmentLegend()}</p>
  </div>`;
}

function findChallengeFromEvent(target) {
  const row = target.closest('[data-open]');
  if (!row) return null;
  return store.getChallenge(row.dataset.open);
}

export function mount(root) {
  const f = store.state.settings.filters;

  bindWeightControls(root);

  root.querySelector('[data-open-search]')?.addEventListener('click', () => document.dispatchEvent(new CustomEvent('open-search')));

  const search = root.querySelector('[data-search]');
  if (search) {
    const handler = () => store.setFilter({ search: search.value });
    search.addEventListener('input', () => {
      clearTimeout(search._t);
      search._t = setTimeout(handler, 220);
    });
  }

  root.querySelectorAll('[data-filter]').forEach(select => {
    select.addEventListener('change', () => store.setFilter({ [select.dataset.filter]: select.value }));
  });

  const fit = root.querySelector('[data-minfit]');
  if (fit) {
    fit.addEventListener('input', () => {
      const label = root.querySelector('[data-fit-label]');
      if (label) label.textContent = fit.value;
    });
    fit.addEventListener('change', () => store.setFilter({ minFit: Number(fit.value) }));
  }

  root.querySelector('[data-sort-select]')?.addEventListener('change', e => store.setSort(e.target.value));

  root.querySelectorAll('[data-sort]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.sort;
      if (store.state.settings.sort === key) store.setSort(key, store.state.settings.direction === 'desc' ? 'asc' : 'desc');
      else store.setSort(key, key === 'title' || key === 'enterprise' ? 'asc' : 'desc');
    });
  });

  root.querySelector('[data-direction]')?.addEventListener('click', () => {
    store.setSort(null, store.state.settings.direction === 'desc' ? 'asc' : 'desc');
  });

  root.querySelectorAll('[data-view]').forEach(btn => {
    btn.addEventListener('click', () => store.setView(btn.dataset.view));
  });

  root.querySelectorAll('[data-clear-filters]').forEach(btn => {
    btn.addEventListener('click', () => store.resetFilters());
  });

  root.querySelectorAll('[data-compare]').forEach(btn => {
    btn.addEventListener('click', () => {
      const result = store.toggleCompare(btn.dataset.compare);
      if (result?.ok === false) alert(result.message);
    });
  });

  root.querySelectorAll('[data-shortlist]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = store.getChallenge(btn.dataset.shortlist);
      if (!c) return;
      store.setDecision(c.key, c.decision === 'shortlisted' ? 'undecided' : 'shortlisted');
    });
  });

  root.querySelectorAll('[data-open]').forEach(el => {
    const open = () => { location.hash = `#/challenge/${encodeURIComponent(el.dataset.open)}`; };
    el.addEventListener('click', e => { if (!e.target.closest('button,a')) open(); });
    el.addEventListener('keydown', e => {
      if (e.target !== el) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
  });
}
