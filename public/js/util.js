/* Shared formatting, escaping and tiny UI helpers. No dependencies. */

export const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ESC[c]);
}

export function attr(value) {
  return esc(value).replace(/`/g, '&#96;');
}

export function fmtDate(iso, opts = {}) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', ...opts });
}

export function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function daysUntil(iso) {
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - Date.now()) / 86400000);
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export function round1(n) {
  return Math.round(n * 10) / 10;
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function debounce(fn, ms = 250) {
  let t;
  const wrapped = (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
  wrapped.flush = (...args) => { clearTimeout(t); fn(...args); };
  return wrapped;
}

export function throttle(fn, ms = 200) {
  let last = 0;
  let timer;
  return (...args) => {
    const now = Date.now();
    const wait = ms - (now - last);
    if (wait <= 0) {
      last = now;
      fn(...args);
    } else if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        last = Date.now();
        fn(...args);
      }, wait);
    }
  };
}

export function safeHttpUrl(url) {
  try {
    const u = new URL(String(url));
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch { return null; }
}

let toastTimer;
export function toast(message, kind = '') {
  const el = document.getElementById('toast');
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = message;
  el.className = `toast ${kind}`.trim();
  el.hidden = false;
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to clipboard', 'ok');
    return true;
  } catch {
    toast('Could not access the clipboard', 'err');
    return false;
  }
}

export function download(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function debounceInput(fn, ms = 220) {
  return debounce(fn, ms);
}

export function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.6-3.6"></path>',
  external: '<path d="M14 4h6v6"></path><path d="M20 4 10 14"></path><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"></path>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z"></path>',
  check: '<path d="M20 6 9 17l-5-5"></path>',
  close: '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>',
  plus: '<path d="M12 5v14"></path><path d="M5 12h14"></path>',
  arrow: '<path d="M5 12h14"></path><path d="m13 6 6 6-6 6"></path>',
  back: '<path d="M19 12H5"></path><path d="m11 18-6-6 6-6"></path>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path d="M7 10l5 5 5-5"></path><path d="M12 15V3"></path>',
  compare: '<path d="M4 7h11"></path><path d="m11 3 4 4-4 4"></path><path d="M20 17H9"></path><path d="m13 13-4 4 4 4"></path>',
  note: '<path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path>',
  skip: '<circle cx="12" cy="12" r="9"></circle><path d="m5.6 5.6 12.8 12.8"></path>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect>',
  list: '<path d="M8 6h13"></path><path d="M8 12h13"></path><path d="M8 18h13"></path><path d="M3 6h.01"></path><path d="M3 12h.01"></path><path d="M3 18h.01"></path>',
  building: '<rect x="4" y="3" width="16" height="18" rx="2"></rect><path d="M9 7h6"></path><path d="M9 11h6"></path><path d="M9 15h4"></path>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3"></path><path d="M20 4v7h-7"></path>',
};

export function icon(name, size = 14, cls = '') {
  return `<svg class="icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

export function tagChips(tags, limit = 8, cls = '') {
  if (!tags?.length) return '';
  const shown = tags.slice(0, limit);
  const extra = tags.length - shown.length;
  return `<div class="tag-row ${cls}">${shown.map(t => `<span class="tag">${esc(t)}</span>`).join('')}${extra > 0 ? `<span class="tag">+${extra}</span>` : ''}</div>`;
}

export function dots(n, max = 5, cls = '') {
  const safe = clamp(Number(n) || 0, 1, max);
  return `<span class="dots ${cls}" title="${safe} / ${max}" aria-label="${safe} out of ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < safe ? 'on' : ''}"></i>`).join('')}</span>`;
}

export function scoreBar(score, cls = '') {
  const value = clamp(Number(score) || 0, 0, 100);
  const tone = value >= 70 ? 'high' : value >= 55 ? 'mid' : 'low';
  return `<span class="score ${cls}"><span class="score-num">${round1(value).toFixed(1)}</span><span class="score-bar ${tone}"><span style="width:${value}%"></span></span></span>`;
}

export function tierPill(tier) {
  return `<span class="pill pill-tier tier-${esc(tier || 'C')}" title="Priority tier ${esc(tier || 'C')}">${esc(tier || 'C')}</span>`;
}

export function decisionPill(status) {
  const s = status || 'undecided';
  const labels = { undecided: 'Undecided', shortlisted: 'Shortlisted', applying: 'Applying', skipped: 'Skipped' };
  return `<span class="pill pill-${s}">${labels[s] || esc(s)}</span>`;
}

export function riskPill(level) {
  return `<span class="pill pill-${esc(level)}">${esc(level)}</span>`;
}

export function emptyState(title, body, action = '') {
  return `<div class="empty-state"><h2>${esc(title)}</h2><p>${esc(body)}</p>${action}</div>`;
}

export function externalLink(url, label, cls = 'src-link') {
  const href = safeHttpUrl(url);
  if (!href) return '';
  return `<a class="${cls}" href="${attr(href)}" target="_blank" rel="noreferrer noopener">${esc(label)} ${icon('external', 11)}</a>`;
}

export function sectionCard(title, body, { id = '', headExtra = '', cls = '' } = {}) {
  return `<section class="section-card ${cls}"${id ? ` id="${attr(id)}"` : ''}>
    <div class="head"><h2>${esc(title)}</h2>${headExtra}</div>
    <div class="body">${body}</div>
  </section>`;
}

export function statCard(label, value, note = '', cls = '') {
  return `<div class="stat-card ${cls}"><div class="k">${esc(label)}</div><div class="v">${value}</div>${note ? `<div class="n">${note}</div>` : ''}</div>`;
}

export function renderTextBlocks(section) {
  if (!section) return '';
  const paras = (section.paragraphs || []).filter(Boolean);
  const bullets = (section.bullets || []).filter(Boolean);
  let out = '';
  paras.forEach(p => { out += `<p>${esc(p)}</p>`; });
  if (bullets.length) out += `<ul>${bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>`;
  if (!out && section.text) out = `<p>${esc(section.text)}</p>`;
  return out;
}

export function matchingTags(tags, dictionary) {
  const map = dictionary || {};
  return (tags || []).filter(t => map[t] != null);
}

export function humanTag(tag) {
  return String(tag || '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}
