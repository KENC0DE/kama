/* Editable profile: quick controls plus raw JSON, with live refit preview. */

import { store } from '../store.js';
import { esc, icon, tierPill, toast } from '../util.js';
import { pageHead, fitPill } from '../ui.js';

function profileJson() {
  return JSON.stringify(store.profile || {}, null, 2);
}

function summary() {
  const p = store.profile || {};
  const skills = Object.keys(p.skills || {}).length;
  const interests = Object.keys(p.interests || {}).length;
  const top = store.challenges.slice().sort((a, b) => b.fit - a.fit).slice(0, 8);
  return `<div class="card card-pad">
    <div class="card-title">Who the fit score is for</div>
    <div class="profile-summary" style="margin-top:8px">
      <div class="profile-line"><span>Name</span><b>${esc(p.name || '—')}</b></div>
      <div class="profile-line"><span>Team size</span><b>${esc(p.teamSize || 1)}</b></div>
      <div class="profile-line"><span>Hours / week</span><b>${esc(p.availableHoursPerWeek ?? '—')}</b></div>
      <div class="profile-line"><span>Builder-AI workflow</span><b>${p.builderAI ? 'Yes' : 'No'}</b></div>
      <div class="profile-line"><span>Attend immersion</span><b>${p.canAttendImmersion ? 'Yes' : 'No'}</b></div>
      <div class="profile-line"><span>Ethiopian citizen / resident</span><b>${p.basedInEthiopia ? 'Yes' : 'No'}</b></div>
      <div class="profile-line"><span>Skills tracked</span><b>${skills}</b></div>
      <div class="profile-line"><span>Interests tracked</span><b>${interests}</b></div>
    </div>
    ${p._missing ? '<div class="warning-box" style="margin-top:9px"><strong>No profile file loaded.</strong> Start the local server (<span class="mono">npm start</span>) so the dashboard can read profile.json.</div>' : ''}
  </div>
  <div class="card card-pad" style="margin-top:12px">
    <div class="card-title">How fit is calculated</div>
    <div class="formula" style="margin-top:8px">fit = 100 × (0.45 × skill match + 0.25 × domain interest + 0.18 × capacity + 0.12 × solo fit)
skill match = average(skills[tag] / 5) over the challenge’s tech tags
domain interest = average(interests[tag] / 5) over domain tags
capacity = min(1, hours/20 × (1 + 0.2×(team−1) + 0.15×builderAI) × 4/(3+effort))
solo fit = team = 1 ? soloFriendly/5 : 0.5 + soloFriendly/10</div>
    <p class="small muted" style="margin-top:8px">Missing tags score 0. If a challenge uses a tag your profile does not mention, add it with a rating of 1–5. You can change the priority weights, but these fit weights are fixed so scores stay comparable.</p>
  </div>
  <div class="card card-pad" style="margin-top:12px">
    <div class="card-title">Top fit right now</div>
    <div style="margin-top:8px">
      ${top.map((c, i) => `<a class="profile-line" href="#/challenge/${encodeURIComponent(c.key)}" style="text-decoration:none"><span class="mono tiny muted" style="min-width:18px">${i + 1}</span><span style="flex:1"><b style="font-family:inherit;font-size:11.5px">${esc(c.title)}</b><br><span class="tiny muted">${esc(c.code)} · ${c.tier} tier · priority ${c.priority.toFixed(1)}</span></span>${fitPill(c.fit)}</a>`).join('')}
    </div>
  </div>`;
}

export function render() {
  const p = store.profile || {};
  return `<div class="app">
    ${pageHead('My profile', 'Make the fit score yours', 'Edit the fields below or the raw JSON. Saving writes profile.json; every challenge re-scores immediately. The scraper never overwrites this file.', `<a class="btn btn-ghost" href="#/challenges">See rankings</a>`)}
    <div class="profile-grid">
      <section class="card">
        <div class="head" style="padding:14px 18px;border-bottom:1px solid var(--line-soft);display:flex;justify-content:space-between;gap:8px;align-items:baseline">
          <div><div class="card-title">Profile editor</div><div class="card-sub">Saved to <span class="file-path">profile.json</span> via the local server</div></div>
          <span class="save-note" data-profile-status>${p._missing ? 'No profile on disk' : 'Loaded'}</span>
        </div>
        <div class="card-body">
          <div class="three-col" style="gap:8px;margin-bottom:10px">
            <div class="field"><label for="p-name">Name / label</label><input class="input" id="p-name" data-quick="name" value="${esc(p.name || '')}"></div>
            <div class="field"><label for="p-team">Team size</label><input class="input" id="p-team" type="number" min="1" step="1" data-quick="teamSize" value="${esc(p.teamSize || 1)}"></div>
            <div class="field"><label for="p-hours">Hours / week</label><input class="input" id="p-hours" type="number" min="0" step="1" data-quick="availableHoursPerWeek" value="${esc(p.availableHoursPerWeek ?? 20)}"></div>
          </div>
          <div class="kv-inline" style="margin-bottom:10px;gap:14px">
            <label class="small"><input type="checkbox" data-quick="builderAI" ${p.builderAI ? 'checked' : ''}> Builder-AI workflow</label>
            <label class="small"><input type="checkbox" data-quick="canAttendImmersion" ${p.canAttendImmersion ? 'checked' : ''}> Can attend 4-week immersion</label>
            <label class="small"><input type="checkbox" data-quick="basedInEthiopia" ${p.basedInEthiopia ? 'checked' : ''}> Ethiopian citizen / legal resident</label>
          </div>
          <label for="profile-json" style="display:block;font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;font-weight:750;color:var(--muted);margin-bottom:4px">Raw JSON</label>
          <textarea class="textarea profile-editor" id="profile-json" data-profile-json spellcheck="false">${esc(profileJson())}</textarea>
          <div class="warning-box" style="margin-top:9px"><strong>Skills and interests are 1–5.</strong> Skill keys are matched against challenge tech tags; interest keys against domain tags (for example <span class="mono">api-integration</span>, <span class="mono">predictive-ml</span>, <span class="mono">aviation</span>). Unknown tags score 0.</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px">
            <button class="btn btn-coral" type="button" data-save-profile>Save profile</button>
            <button class="btn btn-ghost" type="button" data-reload-profile>Reload from disk</button>
            <span class="save-note" data-profile-message></span>
          </div>
        </div>
      </section>
      <aside class="detail-side" style="position:static">
        ${summary()}
      </aside>
    </div>
  </div>`;
}

function validate(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) throw new Error('Profile must be a JSON object.');
  if (typeof profile.teamSize !== 'number' || profile.teamSize < 1) throw new Error('teamSize must be a number ≥ 1.');
  if (typeof profile.availableHoursPerWeek !== 'number' || profile.availableHoursPerWeek < 0) throw new Error('availableHoursPerWeek must be a number ≥ 0.');
  if (!profile.skills || typeof profile.skills !== 'object' || Array.isArray(profile.skills)) throw new Error('skills must be an object of tag → 1–5.');
  if (!profile.interests || typeof profile.interests !== 'object' || Array.isArray(profile.interests)) throw new Error('interests must be an object of tag → 1–5.');
  for (const [tag, value] of Object.entries(profile.skills)) {
    if (typeof value !== 'number' || value < 1 || value > 5) throw new Error(`skills.${tag} must be a number 1–5.`);
  }
  for (const [tag, value] of Object.entries(profile.interests)) {
    if (typeof value !== 'number' || value < 1 || value > 5) throw new Error(`interests.${tag} must be a number 1–5.`);
  }
  return profile;
}

function syncQuickToJson(root) {
  const ta = root.querySelector('[data-profile-json]');
  if (!ta) return;
  try {
    const draft = JSON.parse(ta.value);
    root.querySelectorAll('[data-quick]').forEach(el => {
      const key = el.dataset.quick;
      if (el.type === 'checkbox') draft[key] = el.checked;
      else if (el.type === 'number') draft[key] = el.value === '' ? null : Number(el.value);
      else draft[key] = el.value;
    });
    ta.value = JSON.stringify(draft, null, 2);
  } catch {
    // Leave hand-written invalid JSON alone; the save validation will explain.
  }
}

export function mount(root) {
  const ta = root.querySelector('[data-profile-json]');
  const msg = root.querySelector('[data-profile-message]');
  const status = root.querySelector('[data-profile-status]');

  root.querySelectorAll('[data-quick]').forEach(el => {
    el.addEventListener('change', () => {
      syncQuickToJson(root);
      if (status) status.textContent = 'Edited — not saved';
    });
  });

  ta?.addEventListener('input', () => {
    if (status) status.textContent = 'Edited — not saved';
    if (msg) { msg.textContent = ''; msg.className = 'save-note'; }
  });

  root.querySelector('[data-save-profile]')?.addEventListener('click', async () => {
    if (!ta) return;
    let profile;
    try {
      profile = validate(JSON.parse(ta.value));
    } catch (err) {
      if (msg) { msg.textContent = err.message; msg.className = 'save-note err'; }
      toast('Profile not saved — invalid JSON', 'err');
      return;
    }
    if (msg) { msg.textContent = 'Saving…'; msg.className = 'save-note'; }
    try {
      await store.saveProfile(profile);
      toast('Profile saved — fit scores recomputed', 'ok');
    } catch (err) {
      if (msg) { msg.textContent = err.message; msg.className = 'save-note err'; }
      toast('Could not save profile', 'err');
    }
  });

  root.querySelector('[data-reload-profile]')?.addEventListener('click', async () => {
    if (msg) { msg.textContent = 'Reloading…'; msg.className = 'save-note'; }
    try {
      await store.reloadProfile();
      toast('Profile reloaded from disk', 'ok');
    } catch (err) {
      if (msg) { msg.textContent = err.message; msg.className = 'save-note err'; }
    }
  });
}
