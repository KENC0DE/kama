/* Transparent scoring. Every number shown in the UI can be traced to these functions. */

import { clamp, round1 } from './util.js';

export const DEFAULT_WEIGHTS = { reward: 50, effort: 20, difficulty: 20, competition: 10 };
export const TIER_CUTOFFS = { S: 75, A: 68, B: 60, C: 0 };
export const FIT_WEIGHTS = { skills: 0.45, domain: 0.25, capacity: 0.18, solo: 0.12 };

export function normaliseWeights(weights = DEFAULT_WEIGHTS) {
  const raw = {
    reward: Math.max(0, Number(weights.reward) || 0),
    effort: Math.max(0, Number(weights.effort) || 0),
    difficulty: Math.max(0, Number(weights.difficulty) || 0),
    competition: Math.max(0, Number(weights.competition) || 0),
  };
  const sum = raw.reward + raw.effort + raw.difficulty + raw.competition;
  if (sum <= 0) return { ...DEFAULT_WEIGHTS, _fraction: { reward: .5, effort: .2, difficulty: .2, competition: .1 } };
  return {
    ...raw,
    _fraction: {
      reward: raw.reward / sum,
      effort: raw.effort / sum,
      difficulty: raw.difficulty / sum,
      competition: raw.competition / sum,
    },
  };
}

export function computePriority(item, weights = DEFAULT_WEIGHTS) {
  const w = normaliseWeights(weights);
  const reward = clamp(Number(item.reward) || 0, 0, 5);
  const effort = clamp(Number(item.effort) || 0, 0, 5);
  const difficulty = clamp(Number(item.difficulty) || 0, 0, 5);
  const competition = clamp(Number(item.competition) || 0, 0, 5);
  const score = 100 * (
    w._fraction.reward * (reward / 5) +
    w._fraction.effort * ((6 - effort) / 5) +
    w._fraction.difficulty * ((6 - difficulty) / 5) +
    w._fraction.competition * ((6 - competition) / 5)
  );
  return round1(clamp(score, 0, 100));
}

export function tierFor(score) {
  if (score >= TIER_CUTOFFS.S) return 'S';
  if (score >= TIER_CUTOFFS.A) return 'A';
  if (score >= TIER_CUTOFFS.B) return 'B';
  return 'C';
}

export function skillValue(profile, tag) {
  const v = profile?.skills?.[tag];
  return v == null ? 0 : clamp(Number(v) || 0, 0, 5);
}

export function interestValue(profile, tag) {
  const v = profile?.interests?.[tag];
  return v == null ? 0 : clamp(Number(v) || 0, 0, 5);
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function computeFit(item, profile) {
  const techTags = item.techTags || [];
  const domainTags = item.domainTags || [];
  const teamSize = Math.max(1, Number(profile?.teamSize) || 1);
  const hours = Math.max(0, Number(profile?.availableHoursPerWeek) || 0);
  const builderAI = profile?.builderAI !== false;
  const soloFriendly = clamp(Number(item.soloFriendly) || 3, 1, 5);
  const effort = clamp(Number(item.effort) || 3, 1, 5);

  const techValues = techTags.map(t => ({ tag: t, value: skillValue(profile, t) }));
  const domainValues = domainTags.map(t => ({ tag: t, value: interestValue(profile, t) }));

  const skillMatch = average(techValues.map(x => x.value / 5));
  const domainMatch = average(domainValues.map(x => x.value / 5));

  const capacityBase = (hours / 20) * (1 + 0.2 * (teamSize - 1) + (builderAI ? 0.15 : 0)) * (4 / (3 + effort));
  const capacityMatch = clamp(capacityBase, 0, 1);
  const soloMatch = teamSize <= 1 ? soloFriendly / 5 : clamp(0.5 + soloFriendly / 10, 0, 1);

  const eligibility = [];
  if (profile?.canAttendImmersion === false) {
    eligibility.push({ level: 'high', text: 'Profile says you cannot attend the 4-week in-person immersion in Addis Ababa. At least one team member must attend.' });
  }
  if (profile?.basedInEthiopia === false && teamSize <= 1) {
    eligibility.push({ level: 'high', text: 'Profile says you are not an Ethiopian citizen or legal resident and you are applying solo. Individual applicants must be citizens or legal residents; a team needs at least one Ethiopian citizen.' });
  }
  if (hours < 20) {
    eligibility.push({ level: 'medium', text: `Profile has ${hours} hrs/week available; the programme expects at least 20 hrs/week from one team member.` });
  }

  let fit = 100 * (
    FIT_WEIGHTS.skills * skillMatch +
    FIT_WEIGHTS.domain * domainMatch +
    FIT_WEIGHTS.capacity * capacityMatch +
    FIT_WEIGHTS.solo * soloMatch
  );
  if (profile?.canAttendImmersion === false) fit *= 0.65;
  if (profile?.basedInEthiopia === false && teamSize <= 1) fit *= 0.6;
  fit = round1(clamp(fit, 0, 100));

  const strongest = [...techValues].sort((a, b) => b.value - a.value);
  const strongestDomain = [...domainValues].sort((a, b) => b.value - a.value);
  const missing = techValues.filter(x => x.value === 0).map(x => x.tag);
  const reasons = [];

  if (strongest[0]?.value > 0) {
    reasons.push({ tone: 'good', label: 'Tech match', text: `Strongest: ${strongest.slice(0, 3).filter(x => x.value > 0).map(x => `${x.tag} (${x.value}/5)`).join(', ')}.` });
  } else {
    reasons.push({ tone: 'warn', label: 'Tech match', text: 'None of this challenge’s tech tags are rated in your profile.' });
  }
  if (missing.length) {
    reasons.push({ tone: missing.length > techTags.length / 2 ? 'warn' : 'muted', label: 'Gaps', text: `Not in profile: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ` +${missing.length - 5}` : ''}.` });
  }
  if (strongestDomain[0]?.value > 0) {
    reasons.push({ tone: 'good', label: 'Domain', text: `Interest: ${strongestDomain.slice(0, 3).filter(x => x.value > 0).map(x => `${x.tag} (${x.value}/5)`).join(', ')}.` });
  } else {
    reasons.push({ tone: 'warn', label: 'Domain', text: 'No domain interest is recorded for this challenge.' });
  }
  reasons.push({
    tone: capacityMatch >= 0.75 ? 'good' : capacityMatch >= 0.5 ? 'muted' : 'warn',
    label: 'Capacity',
    text: `${hours} hrs/week, team of ${teamSize}${builderAI ? ', builder-AI workflow' : ''}, effort ${effort}/5 → ${Math.round(capacityMatch * 100)}% capacity fit.`,
  });
  reasons.push({
    tone: soloMatch >= 0.7 ? 'good' : soloMatch >= 0.5 ? 'muted' : 'warn',
    label: 'Solo fit',
    text: `AI-assessed solo-friendliness ${soloFriendly}/5 → ${Math.round(soloMatch * 100)}% for a team of ${teamSize}.`,
  });

  return {
    fit,
    breakdown: {
      skills: round1(skillMatch * 100),
      domain: round1(domainMatch * 100),
      capacity: round1(capacityMatch * 100),
      solo: round1(soloMatch * 100),
    },
    weights: FIT_WEIGHTS,
    techValues,
    domainValues,
    strongest: strongest.filter(x => x.value > 0).slice(0, 5),
    strongestDomain: strongestDomain.filter(x => x.value > 0).slice(0, 5),
    missing,
    eligibility,
    reasons,
  };
}

export function fitBand(score) {
  if (score >= 72) return { label: 'Strong fit', cls: 'pill-strong' };
  if (score >= 58) return { label: 'Good fit', cls: 'pill-good' };
  if (score >= 42) return { label: 'Possible', cls: 'pill-possible' };
  return { label: 'Weak fit', cls: 'pill-weak' };
}

export function priorityParts(item, weights = DEFAULT_WEIGHTS) {
  const w = normaliseWeights(weights);
  return [
    { key: 'reward', label: 'Reward', value: item.reward, invert: false, weight: w._fraction.reward },
    { key: 'effort', label: 'Effort', value: item.effort, invert: true, weight: w._fraction.effort },
    { key: 'difficulty', label: 'Difficulty', value: item.difficulty, invert: true, weight: w._fraction.difficulty },
    { key: 'competition', label: 'Competition', value: item.competition, invert: true, weight: w._fraction.competition },
  ].map(p => ({ ...p, normalised: p.invert ? (6 - p.value) / 5 : p.value / 5 }));
}

const SORTERS = {
  title: c => c.title.toLowerCase(),
  enterprise: c => c.enterpriseName.toLowerCase(),
  priority: c => c.priority,
  fit: c => c.fit,
  tier: c => ({ S: 0, A: 1, B: 2, C: 3 }[c.tier] ?? 9),
  difficulty: c => c.difficulty,
  effort: c => c.effort,
  reward: c => c.reward,
  competition: c => c.competition,
  solo: c => c.soloFriendly,
  decision: c => ({ applying: 0, shortlisted: 1, undecided: 2, skipped: 3 }[c.decision] ?? 9),
  updated: c => new Date(c.updatedAt || c.assessmentGeneratedAt || 0).getTime(),
};

export function sortRows(rows, sort = 'priority', direction = 'desc') {
  const getter = SORTERS[sort] || SORTERS.priority;
  const dir = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = getter(a), vb = getter(b);
    if (typeof va === 'string') return va.localeCompare(vb) * dir;
    if (va === vb) return a.title.localeCompare(b.title);
    return (va - vb) * dir;
  });
}

export function allTags(challenges, field) {
  const counts = new Map();
  for (const c of challenges) for (const t of c[field] || []) counts.set(t, (counts.get(t) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function formulaText(weights) {
  const w = normaliseWeights(weights);
  return `${Math.round(w.reward)}·reward + ${Math.round(w.effort)}·ease + ${Math.round(w.difficulty)}·simplicity + ${Math.round(w.competition)}·openness`;
}
