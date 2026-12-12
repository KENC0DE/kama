/* Single source of truth: loads scraped data + curated assessment + profile,
 * enriches challenges with live priority/fit scores, and persists decisions. */

import { computePriority, computeFit, tierFor, DEFAULT_WEIGHTS } from './scoring.js';
import { debounce, toast } from './util.js';

const LS_STATE = 'kama-decision-desk-v1';
const API = {
  state: '/api/state',
  profile: '/api/profile',
  data: {
    site: '/data/site.json',
    assessments: '/data/assessments.json',
    programme: '/data/programme.json',
    changes: '/data/changes.json',
  },
};

const DEFAULT_FILTERS = {
  enterprise: 'all', tier: 'all', decision: 'all', tag: 'all', minFit: 0, search: '',
};

export const DEFAULT_STATE = {
  version: 1,
  decisions: {},
  notes: {},
  compare: [],
  settings: {
    weights: { ...DEFAULT_WEIGHTS },
    sort: 'priority',
    direction: 'desc',
    view: 'table',
    filters: { ...DEFAULT_FILTERS },
  },
  updatedAt: null,
};

function mergeState(saved) {
  const base = JSON.parse(JSON.stringify(DEFAULT_STATE));
  if (!saved || typeof saved !== 'object') return base;
  return {
    ...base,
    ...saved,
    decisions: { ...base.decisions, ...(saved.decisions || {}) },
    notes: { ...base.notes, ...(saved.notes || {}) },
    compare: Array.isArray(saved.compare) ? [...new Set(saved.compare)].slice(0, 4) : [],
    settings: {
      ...base.settings,
      ...(saved.settings || {}),
      weights: { ...base.settings.weights, ...(saved.settings?.weights || {}) },
      filters: { ...DEFAULT_FILTERS, ...(saved.settings?.filters || {}) },
    },
  };
}

function normaliseDecision(value) {
  if (!value) return { status: 'undecided', updatedAt: null };
  if (typeof value === 'string') return { status: value, updatedAt: null };
  return { status: value.status || 'undecided', updatedAt: value.updatedAt || null };
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

const persistServer = debounce(async function persist(state) {
  try {
    const res = await fetch(API.state, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Server returned ${res.status}`);
    }
  } catch (err) {
    console.warn('Could not persist state to server:', err);
    toast('Saved locally, but could not write state.json — is the server running?', 'err');
  }
}, 350);

export const store = {
  ready: false,
  loadError: null,
  profileMissing: false,
  site: null,
  assessments: null,
  programme: null,
  changes: null,
  profile: null,
  state: mergeState(null),
  challenges: [],
  enterprises: [],
  listeners: new Set(),
  serverAvailable: false,

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },

  emit() {
    for (const fn of this.listeners) {
      try { fn(this); } catch (err) { console.error(err); }
    }
  },

  async init() {
    try {
      const [site, assessments, programme, changes] = await Promise.all([
        fetchJson(API.data.site),
        fetchJson(API.data.assessments),
        fetchJson(API.data.programme),
        fetchJson(API.data.changes).catch(() => null),
      ]);
      this.site = site;
      this.assessments = assessments;
      this.programme = programme;
      this.changes = changes;
      this.profileMissing = false;
      this.state = await this.loadState();
      await this.loadProfile();
      this.recompute();
      this.ready = true;
      this.emit();
      return this;
    } catch (err) {
      console.error(err);
      this.loadError = err;
      this.ready = true;
      this.emit();
      return this;
    }
  },

  async loadState() {
    let local = null;
    try {
      const raw = localStorage.getItem(LS_STATE);
      if (raw) local = mergeState(JSON.parse(raw));
    } catch { /* ignore corrupted local state */ }

    let serverState = null;
    try {
      const res = await fetch(API.state, { cache: 'no-store' });
      if (res.ok) {
        serverState = mergeState(await res.json());
        this.serverAvailable = true;
      }
    } catch { /* server unavailable; local-only mode */ }

    if (!serverState) return local || mergeState(null);
    const localTime = local?.updatedAt ? new Date(local.updatedAt).getTime() : 0;
    const serverTime = serverState.updatedAt ? new Date(serverState.updatedAt).getTime() : 0;
    if (local && localTime > serverTime) {
      persistServer(local);
      return local;
    }
    return serverState;
  },

  async loadProfile() {
    try {
      const res = await fetch(API.profile, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Profile returned ${res.status}`);
      const body = await res.json();
      this.profile = body.profile;
      this.profileMissing = false;
    } catch (err) {
      console.warn('Profile unavailable:', err);
      this.profileMissing = true;
      this.profile = {
        name: 'No profile loaded',
        teamSize: 1,
        availableHoursPerWeek: 20,
        canAttendImmersion: true,
        basedInEthiopia: true,
        builderAI: true,
        skills: {},
        interests: {},
        _missing: true,
      };
    }
  },

  recompute() {
    if (!this.site || !this.assessments) return;
    const weights = this.state.settings.weights;
    const assessmentItems = this.assessments.items || {};

    this.challenges = (this.site.challenges || []).map(challenge => {
      const a = assessmentItems[challenge.key];
      if (!a) {
        return {
          ...challenge,
          difficulty: 3, effort: 3, effortWeeks: 5, reward: 3, competition: 3, soloFriendly: 3,
          difficultyWhy: 'No assessment found for this challenge. Run npm run analyze.',
          effortWhy: '', rewardWhy: '', competitionWhy: '',
          domainTags: ['unclassified'], techTags: ['unclassified'], risks: [], strongSolution: '',
          related: [], priority: computePriority({ difficulty: 3, effort: 3, reward: 3, competition: 3 }, weights),
          tier: tierFor(computePriority({ difficulty: 3, effort: 3, reward: 3, competition: 3 }, weights)),
          assessmentSource: 'missing', needsReview: true,
          fitDetail: computeFit({ techTags: [], domainTags: [], soloFriendly: 3, effort: 3 }, this.profile),
          fit: computeFit({ techTags: [], domainTags: [], soloFriendly: 3, effort: 3 }, this.profile).fit,
          decision: normaliseDecision(this.state.decisions[challenge.key]).status,
          decisionUpdatedAt: normaliseDecision(this.state.decisions[challenge.key]).updatedAt,
          note: this.state.notes[challenge.key] || '',
          updatedAt: challenge.capturedAt,
        };
      }
      const priority = computePriority(a, weights);
      const fitDetail = computeFit(a, this.profile || {});
      const d = normaliseDecision(this.state.decisions[challenge.key]);
      return {
        ...challenge,
        ...a,
        priority,
        tier: tierFor(priority),
        fit: fitDetail.fit,
        fitDetail,
        decision: d.status,
        decisionUpdatedAt: d.updatedAt,
        note: this.state.notes[challenge.key] || '',
        updatedAt: a.generatedAt || challenge.capturedAt,
      };
    });

    this.enterprises = (this.site.enterprises || []).map(ent => {
      const list = this.challenges.filter(c => c.enterpriseKey === ent.key);
      return {
        ...ent,
        challengesFull: list,
        challengeCount: list.length,
        topPriority: list.length ? Math.max(...list.map(c => c.priority)) : 0,
        avgFit: list.length ? Math.round((list.reduce((s, c) => s + c.fit, 0) / list.length) * 10) / 10 : 0,
      };
    });
  },

  saveState({ server = true } = {}) {
    this.state.updatedAt = new Date().toISOString();
    try { localStorage.setItem(LS_STATE, JSON.stringify(this.state)); } catch { /* quota */ }
    if (server) persistServer(this.state);
    this.recompute();
    this.emit();
  },

  update(mutator, opts) {
    mutator(this.state);
    this.saveState(opts);
  },

  setDecision(key, status) {
    this.state.decisions[key] = { status, updatedAt: new Date().toISOString() };
    this.saveState();
  },

  setNote(key, text, { silent = false } = {}) {
    const note = String(text || '');
    if (note.trim()) this.state.notes[key] = note;
    else delete this.state.notes[key];
    this.state.updatedAt = new Date().toISOString();
    try { localStorage.setItem(LS_STATE, JSON.stringify(this.state)); } catch { /* quota */ }
    persistServer(this.state);
    if (!silent) {
      this.recompute();
      this.emit();
    }
  },

  toggleCompare(key) {
    const idx = this.state.compare.indexOf(key);
    if (idx >= 0) this.state.compare.splice(idx, 1);
    else {
      if (this.state.compare.length >= 4) return { ok: false, message: 'Compare up to four challenges at a time. Remove one first.' };
      this.state.compare.push(key);
    }
    this.saveState();
    return { ok: true };
  },

  setCompare(keys) {
    this.state.compare = [...new Set(keys)].filter(k => this.getChallenge(k)).slice(0, 4);
    this.saveState();
  },

  setFilter(patch) {
    this.state.settings.filters = { ...this.state.settings.filters, ...patch };
    this.saveState();
  },

  resetFilters() {
    this.state.settings.filters = { ...DEFAULT_FILTERS };
    this.saveState();
  },

  setWeights(weights) {
    const next = {
      reward: Number(weights.reward) || 0,
      effort: Number(weights.effort) || 0,
      difficulty: Number(weights.difficulty) || 0,
      competition: Number(weights.competition) || 0,
    };
    this.state.settings.weights = Object.values(next).some(v => v > 0) ? next : { ...DEFAULT_WEIGHTS };
    this.saveState();
  },

  resetWeights() {
    this.state.settings.weights = { ...DEFAULT_WEIGHTS };
    this.saveState();
  },

  setView(view) {
    this.state.settings.view = view;
    this.saveState();
  },

  setSort(sort, direction) {
    if (sort) this.state.settings.sort = sort;
    if (direction) this.state.settings.direction = direction;
    this.saveState();
  },

  async saveProfile(profile) {
    const res = await fetch(API.profile, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Server returned ${res.status}`);
    this.profile = body.profile || profile;
    this.profileMissing = false;
    this.recompute();
    this.emit();
    return this.profile;
  },

  async reloadProfile() {
    await this.loadProfile();
    this.recompute();
    this.emit();
  },

  getChallenge(key) {
    return this.challenges.find(c => c.key === key) || null;
  },

  getEnterprise(key) {
    return this.enterprises.find(e => e.key === key) || null;
  },

  decision(key) {
    return normaliseDecision(this.state.decisions[key]);
  },

  counts() {
    const statuses = { applying: 0, shortlisted: 0, skipped: 0, undecided: 0 };
    for (const c of this.challenges) statuses[c.decision] = (statuses[c.decision] || 0) + 1;
    return statuses;
  },

  applying() {
    return this.challenges.filter(c => c.decision === 'applying');
  },

  shortlisted() {
    return this.challenges.filter(c => c.decision === 'shortlisted');
  },

  compareChallenges() {
    return this.state.compare.map(k => this.getChallenge(k)).filter(Boolean);
  },

  stats() {
    const counts = this.counts();
    const scores = this.challenges.map(c => c.fit);
    const avgFit = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0;
    return {
      total: this.challenges.length,
      enterprises: this.enterprises.length,
      sTier: this.challenges.filter(c => c.tier === 'S').length,
      topFit: scores.length ? Math.max(...scores) : 0,
      avgFit,
      applyPlan: this.applying()[0] || this.shortlisted().slice().sort((a, b) => b.fit - a.fit)[0] || null,
      ...counts,
    };
  },
};

export { normaliseDecision, DEFAULT_FILTERS };
