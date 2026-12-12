/* Refresh/change report: what changed since the previous scrape. */

import { store } from '../store.js';
import { esc, icon, fmtDateTime, copyText, emptyState } from '../util.js';
import { pageHead } from '../ui.js';

function changeRow(item, kind) {
  const c = store.getChallenge(item.key);
  const title = c ? `<a href="#/challenge/${encodeURIComponent(c.key)}">${esc(item.title)}</a>` : esc(item.title || item.key);
  const fields = (item.fields || []).map(f => `<span class="pill pill-tag">${esc(f)}</span>`).join(' ');
  return `<div class="change-item">
    <span class="pill ${kind === 'added' ? 'pill-strong' : kind === 'removed' ? 'pill-high' : 'pill-possible'}">${kind}</span>
    <div style="flex:1"><strong>${title}</strong> <span class="tiny muted">${esc(item.enterprise || item.enterpriseName || '')}</span>${fields ? `<div style="margin-top:4px">${fields}</div>` : ''}</div>
  </div>`;
}

function group(title, items, kind) {
  if (!items?.length) return '';
  return `<section class="section-card" style="margin-bottom:12px">
    <div class="head"><h2>${esc(title)}</h2><span class="pill pill-muted">${items.length}</span></div>
    <div class="body"><div class="changes-list">${items.map(x => changeRow(x, kind)).join('')}</div></div>
  </section>`;
}

export function render() {
  const ch = store.changes;
  if (!ch) {
    return `<div class="app">${pageHead('Changes', 'No change report yet', 'Run a refresh to create data/changes.json.')}
      <div class="card card-pad"><div class="copy-row"><span>npm run refresh</span><button type="button" data-copy-cmd>Copy</button></div></div>
    </div>`;
  }
  const s = ch.summary || {};
  const changed = ch.challenges?.changed || [];
  const added = ch.challenges?.added || [];
  const removed = ch.challenges?.removed || [];
  const pages = ch.programmePages || [];
  const ent = ch.enterprises || { added: [], removed: [], changed: [] };

  return `<div class="app">
    ${pageHead('Change watch', ch.firstRun ? 'Baseline capture complete' : 'What changed since the last scrape',
      `Change report generated ${fmtDateTime(ch.generatedAt)}${ch.previousScrapedAt ? `, compared with ${fmtDateTime(ch.previousScrapedAt)}` : ''}. Your decisions, notes and profile are never part of the scrape and are preserved.`,
      `<button class="btn btn-ghost" type="button" data-copy-cmd>Copy refresh command</button>`)}
    <div class="stats-grid" style="grid-template-columns:repeat(5,minmax(0,1fr))">
      <div class="stat-card"><div class="k">Total changes</div><div class="v">${s.total || 0}</div><div class="n">${esc(s.note || '')}</div></div>
      <div class="stat-card"><div class="k">Added</div><div class="v">${s.addedChallenges || 0}</div><div class="n">New challenges</div></div>
      <div class="stat-card"><div class="k">Removed</div><div class="v">${s.removedChallenges || 0}</div><div class="n">No longer on the site</div></div>
      <div class="stat-card"><div class="k">Changed</div><div class="v">${s.changedChallenges || 0}</div><div class="n">Brief text changed</div></div>
      <div class="stat-card"><div class="k">Programme pages</div><div class="v">${s.programmePagesChanged || 0}</div><div class="n">Rules / FAQ / evaluation</div></div>
    </div>

    <div class="layout">
      <div>
        ${ch.firstRun ? '<div class="decision-banner"><div><strong>This was the first capture.</strong><p class="small muted">Everything is listed as baseline content. The next refresh will show real changes against this snapshot.</p></div></div>' : ''}
        ${(s.total === 0 && !ch.firstRun) ? emptyState('No changes detected', 'The public briefs and programme pages are identical to the previous capture. The next refresh will compare against this run.', '<code class="file-path">npm run refresh</code>') : ''}
        ${group('Added challenges', added, 'added')}
        ${group('Removed challenges', removed, 'removed')}
        ${group('Changed challenges', changed, 'changed')}
        ${pages.length ? `<section class="section-card"><div class="head"><h2>Programme pages changed</h2><span class="pill pill-muted">${pages.length}</span></div><div class="body"><div class="changes-list">${pages.map(p => `<div class="change-item"><span class="pill pill-possible">page</span><div><strong>${esc(p.page || p.key || p)}</strong>${p.fields ? `<div style="margin-top:4px">${p.fields.map(f => `<span class="pill pill-tag">${esc(f)}</span>`).join(' ')}</div>` : ''}</div></div>`).join('')}</div></div></section>` : ''}
        ${(ent.added.length || ent.removed.length || ent.changed.length) ? `<section class="section-card"><div class="head"><h2>Enterprise pages changed</h2></div><div class="body"><div class="changes-list">${[...ent.added.map(x => changeRow(x, 'added')), ...ent.removed.map(x => changeRow(x, 'removed')), ...ent.changed.map(x => changeRow(x, 'changed'))].join('')}</div></div></section>` : ''}
      </div>
      <aside class="detail-side" style="position:static">
        <div class="card card-pad">
          <div class="card-title">Refresh safely</div>
          <p class="small muted" style="margin:6px 0 8px">Re-scrape and re-analyse in one command:</p>
          <div class="copy-row"><span>npm run refresh</span><button type="button" data-copy-cmd>Copy</button></div>
          <p class="small muted" style="margin-top:9px">This rewrites <span class="mono">data/site.json</span>, the archived briefs/PDFs and <span class="mono">data/changes.json</span>. It does <strong>not</strong> touch <span class="mono">profile.json</span> or <span class="mono">state.json</span>.</p>
        </div>
        <div class="card card-pad">
          <div class="card-title">Change detection</div>
          <p class="small muted" style="margin:6px 0 0">A challenge is “changed” when its brief hash changes. Additions and removals are matched by challenge key. Programme pages, FAQ and evaluation tables are compared as separate hashes.</p>
        </div>
        <div class="card card-pad">
          <div class="card-title">Raw archive</div>
          <p class="small muted" style="margin:6px 0 0">Original HTML is kept in <span class="mono">data/raw/</span> and PDFs in <span class="mono">data/pdfs/</span>. Open them from the filesystem if a diff looks suspicious.</p>
          <div class="source-list" style="margin-top:8px">
            <a href="/data/raw/page-faq.html" target="_blank" rel="noreferrer noopener">Archived FAQ HTML</a>
            <a href="/data/raw/page-how-it-works.html" target="_blank" rel="noreferrer noopener">Archived how-it-works HTML</a>
            <a href="/data/raw/page-apply.html" target="_blank" rel="noreferrer noopener">Archived application page</a>
          </div>
        </div>
      </aside>
    </div>
  </div>`;
}

export function mount(root) {
  root.querySelectorAll('[data-copy-cmd]').forEach(btn => {
    btn.addEventListener('click', () => copyText('npm run refresh'));
  });
}
