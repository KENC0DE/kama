/* Challenge detail: full brief, AI assessment, priority maths, fit maths, notes and decisions. */

import { store } from '../store.js';
import {
  esc, attr, icon, tierPill, decisionPill, dots, tagChips, renderTextBlocks,
  fmtDate, fmtDateTime, emptyState, safeHttpUrl, externalLink,
} from '../util.js';
import { priorityParts, normaliseWeights, fitBand } from '../scoring.js';
import {
  fitBreakdownRows, bindWeightControls, weightEditor, decisionBanner, fitMeter, notFound, DEADLINE_ISO,
} from '../ui.js';

function assessmentRow(label, value, why, extra = '') {
  return `<div class="assessment-row">
    <div class="assessment-label">${esc(label)}${extra ? `<div class="tiny muted" style="font-weight:400">${extra}</div>` : ''}</div>
    <div class="assessment-value">${value}</div>
    <div class="assessment-note">${esc(why || '')}</div>
  </div>`;
}

function briefSections(c) {
  return (c.sections || []).map(s => `<section class="section-card">
    <div class="head"><h2>${esc(s.title)}</h2><span class="tiny muted">Public brief</span></div>
    <div class="body">${renderTextBlocks(s)}</div>
  </section>`).join('');
}

function assessmentCard(c) {
  const risks = c.risks || [];
  return `<section class="section-card">
    <div class="head">
      <h2>AI assessment</h2>
      <span class="pill pill-muted">${c.assessmentSource === 'curated' ? 'AI-assessed · curated' : 'AI-assessed · placeholder'}</span>
    </div>
    <div class="body">
      ${c.needsReview ? `<div class="warning-box" style="margin-bottom:12px"><strong>Needs review.</strong> This challenge is new or renamed and has only an automatic placeholder assessment. Re-check the brief before relying on these scores.</div>` : ''}
      <p class="small muted" style="margin-top:0">Judgements grounded in the public brief — ${esc(store.assessments?.meta?.assessedBy || 'AI')}. These are <strong>not</strong> official KAMA scores. 1 = easy/bad for inverted scales; 5 = hard/crowded/high-reward.</p>
      ${assessmentRow('Reward', `${c.reward}/5`, c.rewardWhy)}
      ${assessmentRow('Effort', `${c.effort}/5`, c.effortWhy, c.effortWeeks ? `~${c.effortWeeks} person-weeks` : '')}
      ${assessmentRow('Difficulty', `${c.difficulty}/5`, c.difficultyWhy)}
      ${assessmentRow('Competition', `${c.competition}/5`, c.competitionWhy)}
      ${assessmentRow('Solo-friendly', `${c.soloFriendly}/5`, 'How plausible this is for one builder with AI support, versus needing a specialist team, hardware or field operations.')}
      <div class="quote"><strong>Strong solution:</strong> ${esc(c.strongSolution || '—')}</div>
      <h3 style="margin:16px 0 8px;font-size:13px">Risks &amp; watch-outs</h3>
      ${risks.length ? `<div class="risk-list">${risks.map(r => `<div class="risk-item"><span class="pill pill-${esc(r.level)}">${esc(r.level)}</span><span>${esc(r.text)}</span></div>`).join('')}</div>` : '<p class="small muted">No risks recorded.</p>'}
    </div>
  </section>`;
}

function priorityPanel(c) {
  const w = normaliseWeights(store.state.settings.weights);
  const parts = priorityParts(c, store.state.settings.weights);
  return `<div class="card card-pad">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
      <div><div class="card-title">Priority score</div><div class="card-sub">Weighted, live</div></div>
      ${tierPill(c.tier)}
    </div>
    <div style="display:flex;align-items:baseline;gap:8px;margin:8px 0 2px"><b class="mono" style="font-size:38px;letter-spacing:-.05em;line-height:1">${c.priority.toFixed(1)}</b><span class="small muted">/ 100</span></div>
    <div class="meter"><span style="width:${c.priority}%"></span></div>
    <div style="margin-top:10px">
      ${parts.map(p => `<div class="score-line"><span>${esc(p.label)} <span class="tiny muted">${Math.round(p.weight * 100)}%</span></span><span><strong>${p.value}/5</strong> <span class="tiny muted">→ ${(p.normalised * p.weight * 100).toFixed(1)} pts</span></span></div>`).join('')}
    </div>
    <div class="small muted" style="margin-top:8px">S ≥ 75 · A ≥ 68 · B ≥ 60 · C &lt; 60. Lower effort, difficulty and competition score better.</div>
    <details style="margin-top:10px"><summary class="small" style="cursor:pointer;font-weight:700">Adjust my weights</summary><div style="margin-top:9px">${weightEditor({ id: 'detail' })}</div></details>
  </div>`;
}

function fitPanel(c) {
  const f = c.fitDetail;
  const band = fitBand(c.fit);
  return `<div class="card card-pad fit-panel">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
      <div><div class="card-title">Fit for me</div><div class="card-sub">From profile.json · instant</div></div>
      <a class="src-link" href="#/profile">Edit profile</a>
    </div>
    <div class="fit-big" style="margin:9px 0 0"><b>${c.fit.toFixed(1)}</b><span class="pill ${band.cls}">${band.label}</span></div>
    ${fitMeter(c.fit)}
    <div class="tiny muted">45% tech tags · 25% domain interest · 18% capacity · 12% solo fit</div>
    ${fitBreakdownRows(f)}
    <div class="fit-reasons">${f.reasons.map(r => `<div class="fit-reason"><span class="tiny" style="min-width:62px;font-weight:700;color:var(--ink)">${esc(r.label)}</span><span>${esc(r.text)}</span></div>`).join('')}</div>
    ${f.eligibility.length ? f.eligibility.map(e => `<div class="warning-box" style="margin-top:9px"><strong>${esc(e.level === 'high' ? 'Eligibility risk' : 'Commitment')}:</strong> ${esc(e.text)}</div>`).join('') : ''}
  </div>`;
}

function decisionPanel(c) {
  const applying = c.decision === 'applying';
  return `<div class="card card-pad">
    <div class="card-title">My decision</div>
    <div class="card-sub">${c.decisionUpdatedAt ? `Updated ${esc(fmtDate(c.decisionUpdatedAt))}` : 'Saved in state.json'}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0">
      <button class="btn ${c.decision === 'shortlisted' ? 'btn-mint' : 'btn-ghost'} btn-sm" type="button" data-decide="shortlisted">${icon('star', 12)} Shortlist</button>
      <button class="btn ${applying ? 'btn-coral' : 'btn-ghost'} btn-sm" type="button" data-decide="applying">${icon('check', 12)} Applying</button>
      <button class="btn ${c.decision === 'skipped' ? 'btn-danger' : 'btn-ghost'} btn-sm" type="button" data-decide="skipped">${icon('skip', 12)} Skip</button>
      ${c.decision !== 'undecided' ? '<button class="btn btn-ghost btn-sm" type="button" data-decide="undecided">Reset</button>' : ''}
    </div>
    ${applying ? '<div class="warning-box"><strong>Plan for one.</strong> The programme allows one application per team. Do not submit another Track 1A application in the same cycle.</div>' : ''}
    <label for="note" style="display:block;margin-top:12px;font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;font-weight:750;color:var(--muted)">Notes</label>
    <textarea class="textarea" id="note" data-note placeholder="Angle, assumptions, data to request, people to contact…" style="min-height:130px">${esc(c.note || '')}</textarea>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:5px">
      <span class="save-note" data-note-status>Auto-saves as you type</span>
      <button class="btn btn-ghost btn-sm" type="button" data-save-note>Save now</button>
    </div>
  </div>`;
}

function relatedCard(c) {
  const related = (c.related || []).map(r => {
    const other = store.getChallenge(r.key);
    if (!other) return '';
    return `<a class="related-card" href="#/challenge/${encodeURIComponent(other.key)}">
      <strong>${esc(other.title)}</strong>
      <span class="tiny muted">${esc(other.code)} · ${other.tier} tier · ${other.fit.toFixed(0)} fit</span>
      <span>${esc(r.reason)}</span>
    </a>`;
  }).join('');
  if (!related) return '';
  return `<section class="section-card">
    <div class="head"><h2>Related challenges</h2><span class="tiny muted">Reusable components or transferable approach</span></div>
    <div class="body"><div class="related-grid">${related}</div></div>
  </section>`;
}

function originalCard(c) {
  return `<section class="section-card">
    <div class="head"><h2>Original brief</h2><span class="tiny muted">Archived ${esc(fmtDateTime(c.capturedAt))}</span></div>
    <div class="body original">
      ${(c.sections || []).map(s => `<details><summary>${esc(s.title)}</summary><div class="raw">${esc(s.text)}</div></details>`).join('')}
      <details><summary>Full captured text</summary><div class="raw">${esc(c.originalText || c.articleText || '')}</div></details>
    </div>
  </section>`;
}

function enterpriseCard(c) {
  const ent = store.getEnterprise(c.enterpriseKey);
  if (!ent) return '';
  return `<div class="card card-pad">
    <div class="cc-ent">${esc(ent.acronym)} · ${esc(ent.sector)}</div>
    <h3 style="margin-top:4px">${esc(ent.name)}</h3>
    <p class="small muted">${esc(ent.tagline || '')}</p>
    <div class="fact-grid">${(ent.keyFacts || []).slice(0, 4).map(f => `<div class="fact"><b>${esc(f.value)}</b><span>${esc(f.label)}</span></div>`).join('')}</div>
    <a class="btn btn-ghost btn-sm" style="margin-top:10px" href="#/enterprise/${encodeURIComponent(ent.key)}">Enterprise overview</a>
  </div>`;
}

function realityCard(c) {
  return `<div class="card card-pad">
    <div class="card-title">Programme reality</div>
    <div class="score-line"><span>Application limit</span><strong>1 / cycle</strong></div>
    <div class="score-line"><span>Immersion</span><strong>4 weeks, Addis</strong></div>
    <div class="score-line"><span>Pilot</span><strong>12 weeks</strong></div>
    <div class="score-line"><span>Founder time</span><strong>20 hrs/week +</strong></div>
    <p class="small muted" style="margin:8px 0 0">The 7 Jan 2027 deadline is only the application. Nothing needs to be built by then.</p>
    <a class="btn btn-ghost btn-sm" style="margin-top:8px" href="#/programme">Read the rules</a>
  </div>`;
}

export function render({ key } = {}) {
  const c = store.getChallenge(key);
  if (!c) return `<div class="app">${notFound('Challenge not found', 'It may have been renamed or removed in the latest scrape. Check the Changes page for the diff.')}</div>`;
  const applyHref = safeHttpUrl(c.applyHref);
  const sourceHref = safeHttpUrl(c.sourceUrl);
  const pdfHref = c.pdf?.filename ? `/pdfs/${encodeURIComponent(c.pdf.filename)}` : null;
  const ent = store.getEnterprise(c.enterpriseKey);
  const compared = store.state.compare.includes(c.key);

  return `<div class="app">
    <section class="detail-hero">
      <div class="crumbs"><a href="#/challenges">Challenges</a> <span>/</span> ${ent ? `<a href="#/enterprise/${encodeURIComponent(ent.key)}">${esc(ent.acronym)}</a> <span>/</span>` : ''} <span>Challenge ${esc(c.number || '')}</span></div>
      <p class="eyebrow">${esc(c.enterpriseName)} · ${esc((c.domainTags || []).join(' · '))}</p>
      <h1>${esc(c.title)}</h1>
      <p class="q">${esc(c.question)}</p>
      <div class="detail-meta">
        ${tierPill(c.tier)} <span class="pill pill-muted">priority ${c.priority.toFixed(1)}</span>
        <span class="pill pill-muted">fit ${c.fit.toFixed(1)}</span>
        ${decisionPill(c.decision)}
        ${c.needsReview ? '<span class="pill pill-medium">needs review</span>' : ''}
        ${tagChips(c.techTags, 5)}
      </div>
      <div class="detail-actions">
        <button class="btn ${c.decision === 'applying' ? 'btn-coral' : ''}" type="button" data-decide="applying">${icon('check', 13)} ${c.decision === 'applying' ? 'Applying' : 'Mark as applying'}</button>
        <button class="btn btn-ghost" type="button" data-decide="shortlisted">${icon('star', 13)} ${c.decision === 'shortlisted' ? 'Shortlisted' : 'Shortlist'}</button>
        <button class="btn btn-ghost" type="button" data-toggle-compare>${icon('compare', 13)} ${compared ? 'In compare' : 'Compare'}</button>
        ${applyHref ? `<a class="btn btn-mint" href="${attr(applyHref)}" target="_blank" rel="noreferrer noopener">Apply on KAMA ${icon('external', 12)}</a>` : ''}
        ${pdfHref ? `<a class="btn btn-ghost" href="${attr(pdfHref)}" target="_blank" rel="noreferrer noopener">${icon('download', 13)} Brief PDF</a>` : '<span class="pill pill-muted">No PDF on site</span>'}
        ${sourceHref ? `<a class="src-link" href="${attr(sourceHref)}" target="_blank" rel="noreferrer noopener">Source page ${icon('external', 11)}</a>` : ''}
      </div>
    </section>

    ${decisionBanner()}

    <div class="detail-grid">
      <div class="detail-main">
        ${briefSections(c)}
        ${assessmentCard(c)}
        ${relatedCard(c)}
        ${originalCard(c)}
      </div>
      <aside class="detail-side">
        ${priorityPanel(c)}
        ${fitPanel(c)}
        ${decisionPanel(c)}
        ${realityCard(c)}
        ${enterpriseCard(c)}
        <div class="card card-pad">
          <div class="card-title">Sources &amp; archive</div>
          <div class="source-list" style="margin-top:8px">
            ${sourceHref ? `<a href="${attr(sourceHref)}" target="_blank" rel="noreferrer noopener">Public challenge page</a>` : ''}
            ${applyHref ? `<a href="${attr(applyHref)}" target="_blank" rel="noreferrer noopener">Application link (Track 1A)</a>` : ''}
            ${pdfHref ? `<a href="${attr(pdfHref)}" target="_blank" rel="noreferrer noopener">Archived PDF brief</a>` : ''}
            <span class="muted">Captured ${esc(fmtDateTime(c.capturedAt))}</span>
            ${c.contentHash ? `<span class="muted">Hash ${esc(c.contentHash.slice(0, 16))}…</span>` : ''}
          </div>
        </div>
      </aside>
    </div>
  </div>`;
}

export function mount(root, { key } = {}) {
  const c = store.getChallenge(key);
  if (!c) return;

  root.querySelector('[data-open-search]')?.addEventListener('click', () => document.dispatchEvent(new CustomEvent('open-search')));
  bindWeightControls(root);

  root.querySelectorAll('[data-decide]').forEach(btn => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.decide;
      if (next === 'applying') {
        const others = store.applying().filter(x => x.key !== c.key);
        if (others.length) {
          const ok = confirm(`Only one application is allowed per team. Mark “${c.title}” as applying and move ${others.length === 1 ? `“${others[0].title}”` : `${others.length} other challenges`} back to shortlisted?`);
          if (!ok) return;
        }
        store.update(state => {
          const now = new Date().toISOString();
          for (const other of others) state.decisions[other.key] = { status: 'shortlisted', updatedAt: now };
          state.decisions[c.key] = { status: 'applying', updatedAt: now };
        });
      } else {
        store.setDecision(c.key, next);
      }
      const labels = { applying: 'Marked as applying — the single application', shortlisted: 'Shortlisted', skipped: 'Skipped', undecided: 'Decision reset' };
      import('../util.js').then(({ toast }) => toast(labels[next] || 'Saved', 'ok'));
    });
  });

  root.querySelector('[data-toggle-compare]')?.addEventListener('click', () => {
    const result = store.toggleCompare(c.key);
    if (result?.ok === false) { alert(result.message); return; }
    import('../util.js').then(({ toast }) => toast(store.state.compare.includes(c.key) ? 'Added to compare' : 'Removed from compare', 'ok'));
  });

  const ta = root.querySelector('[data-note]');
  const status = root.querySelector('[data-note-status]');
  let timer;
  const save = () => {
    if (!ta) return;
    clearTimeout(timer);
    store.setNote(c.key, ta.value, { silent: true });
    if (status) { status.textContent = 'Saved to state.json'; status.className = 'save-note ok'; }
  };
  if (ta) {
    ta.addEventListener('input', () => {
      if (status) { status.textContent = 'Unsaved…'; status.className = 'save-note'; }
      clearTimeout(timer);
      timer = setTimeout(save, 700);
    });
    ta.addEventListener('blur', save);
    ta.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); save(); }
    });
  }
  root.querySelector('[data-save-note]')?.addEventListener('click', save);
}
