/* Side-by-side comparison of up to four challenges. */

import { store } from '../store.js';
import { esc, attr, icon, tierPill, decisionPill, tagChips, emptyState, renderTextBlocks } from '../util.js';
import { priorityParts } from '../scoring.js';
import { pageHead, notFound } from '../ui.js';

function list(items, ordered = false) {
  const clean = (items || []).filter(Boolean);
  if (!clean.length) return '<span class="muted">—</span>';
  const tag = ordered ? 'ol' : 'ul';
  return `<${tag}>${clean.map(x => `<li>${esc(x)}</li>`).join('')}</${tag}>`;
}

function sectionLists(section) {
  if (!section) return '<span class="muted">—</span>';
  const paras = (section.paragraphs || []).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('');
  return paras + list(section.bullets);
}

function headCell(c) {
  return `<th>
    <div class="cmp-head">
      <div>${tierPill(c.tier)} ${decisionPill(c.decision)}</div>
      <strong><a href="#/challenge/${encodeURIComponent(c.key)}">${esc(c.title)}</a></strong>
      <span class="muted">${esc(c.code)} · ${esc(c.enterpriseName)}</span>
      <div class="tag-row">${tagChips([...(c.domainTags || []), ...(c.techTags || [])], 3)}</div>
      <button class="btn btn-ghost btn-sm remove" type="button" data-remove="${esc(c.key)}">Remove</button>
    </div>
  </th>`;
}

function priorityCell(c) {
  return `<strong class="mono">${c.priority.toFixed(1)}</strong> <span class="tiny muted">/ 100</span><br><span class="tiny muted">${c.tier} tier</span>`;
}

function fitCell(c) {
  return `<strong class="mono">${c.fit.toFixed(1)}</strong> <span class="tiny muted">/ 100</span>`;
}

function scoresCell(c) {
  return `<div class="kv-inline">
    <span class="pill pill-tag">R ${c.reward}</span>
    <span class="pill pill-tag">E ${c.effort}</span>
    <span class="pill pill-tag">D ${c.difficulty}</span>
    <span class="pill pill-tag">C ${c.competition}</span>
    <span class="pill pill-tag">Solo ${c.soloFriendly}</span>
  </div>`;
}

function risksCell(c) {
  if (!c.risks?.length) return '<span class="muted">—</span>';
  return `<ul>${c.risks.map(r => `<li><strong class="tiny" style="color:var(--ink)">${esc(r.level)}:</strong> ${esc(r.text)}</li>`).join('')}</ul>`;
}

function notesCell(c) {
  return c.note ? `<div class="small" style="white-space:pre-wrap">${esc(c.note)}</div>` : '<span class="muted">—</span>';
}

const ROWS = [
  ['Enterprise', c => `<a href="#/enterprise/${encodeURIComponent(c.enterpriseKey)}">${esc(c.enterpriseName)}</a><br><span class="tiny muted">${esc(store.getEnterprise(c.enterpriseKey)?.sector || '')}</span>`],
  ['Priority', priorityCell],
  ['Fit for me', fitCell],
  ['AI scores', scoresCell],
  ['Strong solution', c => `<p>${esc(c.strongSolution || '—')}</p>`],
  ['Why this fits', c => `<div class="fit-reasons">${c.fitDetail.reasons.map(r => `<div class="fit-reason"><span class="tiny" style="min-width:58px;font-weight:700;color:var(--ink)">${esc(r.label)}</span><span>${esc(r.text)}</span></div>`).join('')}</div>`],
  ['Key requirements', c => sectionLists(c.requirements)],
  ['What the pilot measures', c => sectionLists(c.pilotMeasures)],
  ['Enterprise resources', c => sectionLists(c.resources)],
  ['Pilot timeline', c => sectionLists(c.timeline)],
  ['Risks', risksCell],
  ['Domain tags', c => tagChips(c.domainTags, 8) || '<span class="muted">—</span>'],
  ['Tech tags', c => tagChips(c.techTags, 8) || '<span class="muted">—</span>'],
  ['My notes', notesCell],
];

export function render() {
  const selected = store.compareChallenges();
  if (!selected.length) {
    return `<div class="app">${pageHead('Compare', 'Nothing to compare yet', 'Add up to four challenges from the table, a detail page, or the picker below.')}
      <div class="card card-pad">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
          <div class="field" style="flex:1;min-width:260px"><label for="cmp-pick">Add a challenge</label><select class="select" id="cmp-pick">${store.challenges.map(c => `<option value="${esc(c.key)}">${esc(c.title)} — ${esc(c.code)} (${c.fit.toFixed(0)} fit)</option>`).join('')}</select></div>
          <button class="btn btn-coral" type="button" data-add-cmp>${icon('plus', 13)} Add</button>
        </div>
        <p class="small muted" style="margin:12px 0 0">Or open the <a href="#/challenges">challenge table</a> and use the compare icon.</p>
      </div>
    </div>`;
  }

  const available = store.challenges.filter(c => !store.state.compare.includes(c.key));
  return `<div class="app">
    ${pageHead('Compare', `${selected.length} challenge${selected.length === 1 ? '' : 's'} side by side`, 'Scores, requirements, pilot measures and risks. Everything comes from the scraped briefs plus the labelled AI assessment.', `<button class="btn btn-ghost" type="button" onclick="window.print()">Print</button> <button class="btn btn-ghost" type="button" data-clear-cmp>Clear all</button>`)}
    <div class="card card-pad" style="margin-bottom:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:end">
      <div class="field" style="flex:1;min-width:240px"><label for="cmp-pick">Add another</label>
        <select class="select" id="cmp-pick" ${available.length ? '' : 'disabled'}>
          ${available.length ? available.map(c => `<option value="${esc(c.key)}">${esc(c.title)} — ${esc(c.code)} (${c.fit.toFixed(0)} fit)</option>`).join('') : '<option>All challenges already selected</option>'}
        </select>
      </div>
      <button class="btn btn-coral" type="button" data-add-cmp ${available.length && selected.length < 4 ? '' : 'disabled'}>${icon('plus', 13)} Add</button>
      <span class="small muted">${selected.length} / 4 selected</span>
    </div>
    <div class="compare-wrap">
      <table class="compare">
        <thead><tr><th class="rowlabel">Attribute</th>${selected.map(headCell).join('')}</tr></thead>
        <tbody>${ROWS.map(([label, fn]) => `<tr><td class="rowlabel">${esc(label)}</td>${selected.map(c => `<td>${fn(c)}</td>`).join('')}</tr>`).join('')}
          <tr><td class="rowlabel">Actions</td>${selected.map(c => `<td><div style="display:flex;gap:5px;flex-wrap:wrap">
            <a class="btn btn-ghost btn-sm" href="#/challenge/${encodeURIComponent(c.key)}">Open</a>
            ${c.decision !== 'applying' ? `<button class="btn btn-ghost btn-sm" type="button" data-apply="${esc(c.key)}">Apply to this</button>` : '<span class="pill pill-applying">Applying</span>'}
          </div></td>`).join('')}</tr>
        </tbody>
      </table>
    </div>
    <p class="small muted" style="margin-top:12px">Only one application is allowed per team per cycle. “Apply to this” replaces any other applying choice.</p>
  </div>`;
}

export function mount(root) {
  const add = root.querySelector('[data-add-cmp]');
  const pick = root.querySelector('#cmp-pick');
  add?.addEventListener('click', () => {
    if (!pick || !pick.value) return;
    const result = store.toggleCompare(pick.value);
    if (result?.ok === false) alert(result.message);
  });

  root.querySelectorAll('[data-remove]').forEach(btn => {
    btn.addEventListener('click', () => store.toggleCompare(btn.dataset.remove));
  });

  root.querySelector('[data-clear-cmp]')?.addEventListener('click', () => {
    if (confirm('Clear the comparison list? Your decisions and notes are kept.')) store.setCompare([]);
  });

  root.querySelectorAll('[data-apply]').forEach(btn => {
    btn.addEventListener('click', () => {
      const others = store.applying().filter(c => c.key !== btn.dataset.apply);
      if (others.length && !confirm('Only one application is allowed. Replace your current applying choice?')) return;
      store.update(state => {
        const now = new Date().toISOString();
        for (const o of others) state.decisions[o.key] = { status: 'shortlisted', updatedAt: now };
        state.decisions[btn.dataset.apply] = { status: 'applying', updatedAt: now };
      });
    });
  });
}
