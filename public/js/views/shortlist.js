/* Shortlist board: applying / shortlisted / skipped, with persistent notes. */

import { store } from '../store.js';
import { esc, icon, tierPill, download, fmtDate, plural, emptyState } from '../util.js';
import { pageHead, decisionBanner, fitPill } from '../ui.js';

const COLUMNS = [
  { key: 'applying', title: 'Applying', note: 'The one application', cls: 'var(--coral)' },
  { key: 'shortlisted', title: 'Shortlisted', note: 'Still deciding', cls: 'var(--mint-dark)' },
  { key: 'skipped', title: 'Skipped', note: 'Not pursuing', cls: 'var(--muted)' },
];

function miniCard(c, column) {
  const next = {
    applying: [['shortlisted', 'Back to shortlist'], ['skipped', 'Skip']],
    shortlisted: [['applying', 'Apply to this'], ['skipped', 'Skip'], ['undecided', 'Remove']],
    skipped: [['shortlisted', 'Restore'], ['undecided', 'Remove']],
  }[column] || [];
  return `<div class="mini-card">
    <div class="mc-top">
      <div style="min-width:0">
        <div class="tiny muted">${esc(c.code)} · ${esc(c.enterpriseName)}</div>
        <strong><a href="#/challenge/${encodeURIComponent(c.key)}">${esc(c.title)}</a></strong>
      </div>
      ${tierPill(c.tier)}
    </div>
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
      ${fitPill(c.fit)}
      <span class="tiny muted">priority ${c.priority.toFixed(1)}</span>
    </div>
    <textarea class="note-input" data-note="${esc(c.key)}" placeholder="Notes for this challenge…" aria-label="Notes for ${esc(c.title)}">${esc(c.note || '')}</textarea>
    <div class="mc-actions">
      ${next.map(([status, label]) => `<button class="btn btn-ghost btn-sm" type="button" data-move="${esc(c.key)}" data-status="${status}">${esc(label)}</button>`).join('')}
      <a class="btn btn-ghost btn-sm" href="#/challenge/${encodeURIComponent(c.key)}">Open</a>
    </div>
  </div>`;
}

function column(col, items) {
  return `<div class="shortlist-col">
    <h3><span style="color:${col.cls}">${esc(col.title)}</span><span class="pill pill-muted">${items.length}</span></h3>
    <div class="tiny muted">${esc(col.note)}</div>
    <div class="col-body">
      ${items.length ? items.map(c => miniCard(c, col.key)).join('') : `<div class="empty-col">Nothing here yet.</div>`}
    </div>
  </div>`;
}

function planCheck() {
  const p = store.profile || {};
  const applying = store.applying();
  const hours = Number(p.availableHoursPerWeek) || 0;
  const team = Math.max(1, Number(p.teamSize) || 1);
  const checks = [
    {
      ok: applying.length === 1,
      watch: applying.length > 1,
      label: 'One application',
      text: applying.length === 1
        ? `“${applying[0].title}” is the single application.`
        : applying.length > 1
          ? `${applying.length} marked applying. The portal allows one.`
          : 'Nothing marked applying yet.',
    },
    {
      ok: hours >= 20,
      watch: hours < 20,
      label: '20 hrs/week',
      text: `Profile says ${hours} hrs/week. At least one member must commit 20 hrs/week during immersion.`,
    },
    {
      ok: p.canAttendImmersion !== false,
      watch: p.canAttendImmersion === false,
      label: '4-week immersion',
      text: p.canAttendImmersion === false ? 'Profile says you cannot attend in person.' : 'At least one member must be in Addis for four weeks.',
    },
    {
      ok: p.basedInEthiopia !== false || team > 1,
      watch: p.basedInEthiopia === false && team <= 1,
      label: 'Citizenship / residency',
      text: p.basedInEthiopia === false && team <= 1 ? 'A solo applicant must be an Ethiopian citizen or legal resident.' : 'At least one team member must be an Ethiopian citizen.',
    },
    {
      ok: hours >= 40 || team > 1,
      watch: hours < 40 && team <= 1,
      label: 'Full-time pilot founder',
      text: hours >= 40 ? 'You have full-time hours for the 12-week pilot.' : 'One founder must be full-time for the 12-week pilot; plan for this before applying.',
    },
  ];
  return `<div class="card card-pad" style="margin-bottom:12px">
    <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;flex-wrap:wrap">
      <div><div class="card-title">Plan vs programme rules</div><div class="card-sub">A quick consistency check against the commitment and eligibility pages</div></div>
      <a class="src-link" href="#/programme">Rules</a>
    </div>
    <div class="three-col" style="margin-top:9px;gap:8px">
      ${checks.map(c => `<div class="fact" style="padding:9px 10px">
        <div style="display:flex;justify-content:space-between;gap:6px;align-items:center"><b style="font-size:12px">${esc(c.label)}</b><span class="pill ${c.watch ? 'pill-medium' : c.ok ? 'pill-strong' : 'pill-muted'}">${c.watch ? 'watch' : c.ok ? 'ok' : '—'}</span></div>
        <span style="margin-top:3px;font-size:10px;letter-spacing:0;text-transform:none;color:var(--muted)">${esc(c.text)}</span>
      </div>`).join('')}
    </div>
  </div>`;
}

function suggestions() {
  const undecided = store.challenges.filter(c => c.decision === 'undecided').sort((a, b) => b.fit - a.fit).slice(0, 5);
  if (!undecided.length) return '';
  return `<div class="card card-pad" style="margin-top:14px">
    <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;flex-wrap:wrap">
      <div><div class="card-title">High-fit challenges you haven’t sorted</div><div class="card-sub">Quick add from the top of your fit ranking</div></div>
      <a class="src-link" href="#/challenges">Open all challenges</a>
    </div>
    <div class="cards-grid" style="padding:12px 0 0;grid-template-columns:repeat(2,minmax(0,1fr))">
      ${undecided.map(c => `<div class="mini-card">
        <div class="mc-top"><div><div class="tiny muted">${esc(c.code)}</div><strong>${esc(c.title)}</strong></div>${tierPill(c.tier)}</div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${fitPill(c.fit)}<span class="tiny muted">priority ${c.priority.toFixed(1)}</span></div>
        <div class="mc-actions"><button class="btn btn-ghost btn-sm" type="button" data-move="${esc(c.key)}" data-status="shortlisted">Shortlist</button><button class="btn btn-ghost btn-sm" type="button" data-move="${esc(c.key)}" data-status="skipped">Skip</button></div>
      </div>`).join('')}
    </div>
  </div>`;
}

export function render() {
  const applying = store.challenges.filter(c => c.decision === 'applying').sort((a, b) => b.fit - a.fit);
  const shortlisted = store.challenges.filter(c => c.decision === 'shortlisted').sort((a, b) => b.fit - a.fit);
  const skipped = store.challenges.filter(c => c.decision === 'skipped').sort((a, b) => b.fit - a.fit);
  const counts = store.counts();

  return `<div class="app">
    ${pageHead('Decision board', 'Shortlist, skip, and choose the one application',
      'The programme allows one application per team per cycle. Use “Applying” on exactly one Track 1A challenge. Notes are saved to state.json and survive re-scrapes.',
      `<button class="btn btn-ghost" type="button" data-export>Export decisions</button>`)}
    ${decisionBanner()}
    ${counts.applying > 1 ? `<div class="warning-box" style="margin-bottom:12px"><strong>Blocking issue:</strong> ${counts.applying} challenges are marked applying. The portal will not allow more than one application per team. Choose one; the others should be shortlisted.</div>` : ''}
    ${planCheck()}
    <div class="shortlist-cols">
      ${COLUMNS.map(col => column(col, { applying, shortlisted, skipped }[col.key])).join('')}
    </div>
    ${suggestions()}
    <p class="small muted" style="margin-top:14px">Notes save automatically. Decisions live in <span class="file-path">state.json</span>; export a copy before moving machines.</p>
  </div>`;
}

export function mount(root) {
  root.querySelectorAll('[data-move]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.move;
      const status = btn.dataset.status;
      if (status === 'applying') {
        const others = store.applying().filter(c => c.key !== key);
        if (others.length) {
          const target = store.getChallenge(key);
          if (!confirm(`Only one application is allowed. Mark “${target.title}” as applying and move ${others.length === 1 ? `“${others[0].title}”` : `${others.length} others`} back to shortlisted?`)) return;
        }
        store.update(state => {
          const now = new Date().toISOString();
          for (const c of store.applying()) {
            if (c.key !== key) state.decisions[c.key] = { status: 'shortlisted', updatedAt: now };
          }
          state.decisions[key] = { status: 'applying', updatedAt: now };
        });
      } else {
        store.setDecision(key, status);
      }
    });
  });

  const timers = new Map();
  root.querySelectorAll('[data-note]').forEach(ta => {
    const key = ta.dataset.note;
    const save = () => {
      clearTimeout(timers.get(key));
      store.setNote(key, ta.value, { silent: true });
      ta.style.borderColor = 'var(--mint-dark)';
      setTimeout(() => { ta.style.borderColor = ''; }, 800);
    };
    ta.addEventListener('input', () => {
      clearTimeout(timers.get(key));
      timers.set(key, setTimeout(save, 700));
    });
    ta.addEventListener('blur', save);
  });

  root.querySelector('[data-export]')?.addEventListener('click', () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profileName: store.profile?.name,
      decisions: store.state.decisions,
      notes: store.state.notes,
      applying: store.applying().map(c => ({ key: c.key, title: c.title })),
      shortlisted: store.shortlisted().map(c => ({ key: c.key, title: c.title })),
    };
    download(`kama-decisions-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2));
  });
}
