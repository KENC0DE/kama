#!/usr/bin/env node
/**
 * Merge the scraped briefs with the curated AI assessments and derive
 * priority scores, tiers, tags, extracted requirements and cross-challenge
 * relationships.
 *
 * New/renamed challenges are not dropped: they receive a clearly marked
 * heuristic placeholder and are surfaced as "needs review".
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const readJson = async p => JSON.parse(await fs.readFile(p, 'utf8'));

const site = await readJson(path.join(DATA, 'site.json'));
const curated = await readJson(path.join(ROOT, 'analysis', 'assessments.json'));

const FORMULA = curated.formula;
const weights = FORMULA.weights;

function computePriority(item, w = weights) {
  const total = (w.reward || 0) + (w.effort || 0) + (w.difficulty || 0) + (w.competition || 0) || 1;
  const raw = 100 * (
    (w.reward || 0) * (item.reward / 5) +
    (w.effort || 0) * ((6 - item.effort) / 5) +
    (w.difficulty || 0) * ((6 - item.difficulty) / 5) +
    (w.competition || 0) * ((6 - item.competition) / 5)
  ) / total;
  return Math.round(Math.max(0, Math.min(100, raw)) * 10) / 10;
}

function tierFor(score) {
  if (score >= FORMULA.tiers.S) return 'S';
  if (score >= FORMULA.tiers.A) return 'A';
  if (score >= FORMULA.tiers.B) return 'B';
  return 'C';
}

const KEYWORD_TAGS = [
  [/\b(payment|mobile money|papss|settlement|remittance)\b/i, ['payments', 'mobile-money', 'cross-border'], ['payments', 'fintech']],
  [/\b(identity|fayda|biometric|consent)\b/i, ['identity', 'consent', 'api-integration'], ['digital-identity', 'govtech']],
  [/\b(credit|loan|repayment|collateral|appraisal)\b/i, ['credit-scoring', 'predictive-ml', 'data-platform'], ['banking', 'credit-risk']],
  [/\b(farm|soil|fertiliser|tractor|harvester|agricultur)\b/i, ['mobile', 'data-platform', 'geospatial'], ['agriculture', 'agri-tech']],
  [/\b(transformer|feeder|grid|electric|scada|outage)\b/i, ['gis', 'iot', 'data-integration'], ['energy', 'utilities']],
  [/\b(baggage|flight|airline|aviation|cargo)\b/i, ['data-integration', 'predictive-ml', 'real-time'], ['aviation', 'logistics']],
  [/\b(machine|maintenance|factory|manufactur|sensor)\b/i, ['iot', 'sensors', 'predictive-ml'], ['manufacturing', 'industrial-iot']],
  [/\b(passport|border|face|photo|document)\b/i, ['computer-vision', 'biometrics', 'image-processing'], ['border-security', 'biometrics']],
  [/\b(marketplace|artisan|craft|tourist|e-?commerce)\b/i, ['marketplace', 'payments', 'web'], ['tourism', 'ecommerce']],
  [/\b(workflow|document|onboarding|case|decision)\b/i, ['workflow-automation', 'document-processing', 'api-integration'], ['workflow', 'govtech']],
];

function heuristic(challenge) {
  const text = `${challenge.title} ${challenge.question} ${challenge.summary} ${challenge.originalText}`;
  const tech = new Set(), domain = new Set();
  for (const [re, t, d] of KEYWORD_TAGS) {
    if (re.test(text)) { t.forEach(x => tech.add(x)); d.forEach(x => domain.add(x)); }
  }
  return {
    difficulty: 3,
    difficultyWhy: 'Auto-assessed placeholder: no curated review exists for this challenge yet.',
    effort: 3,
    effortWeeks: 5,
    effortWhy: 'Auto-assessed placeholder: assume ~5 person-weeks to a pilot MVP; review the brief.',
    reward: 3,
    rewardWhy: 'Auto-assessed placeholder: reward not yet reviewed against enterprise scale and procurement path.',
    competition: 3,
    competitionWhy: 'Auto-assessed placeholder: competition not yet reviewed.',
    risks: [{ level: 'medium', text: 'This challenge is new or renamed since the curated analysis; review it manually.' }],
    domainTags: [...domain].length ? [...domain] : ['unclassified'],
    techTags: [...tech].length ? [...tech] : ['unclassified'],
    soloFriendly: 3,
    strongSolution: 'Auto-generated placeholder. Read the original brief and write a strong-solution summary.',
    relatedKeys: [],
    needsReview: true,
    assessmentSource: 'auto',
  };
}

const pairs = curated.relatedPairs || [];
const relatedMap = new Map();
for (const p of pairs) {
  if (!relatedMap.has(p.a)) relatedMap.set(p.a, []);
  if (!relatedMap.has(p.b)) relatedMap.set(p.b, []);
  relatedMap.get(p.a).push({ key: p.b, reason: p.reason });
  relatedMap.get(p.b).push({ key: p.a, reason: p.reason });
}

function extractSection(challenge, pattern) {
  const s = challenge.sections.find(x => pattern.test(x.title));
  return s ? { title: s.title, paragraphs: s.paragraphs, bullets: s.bullets, text: s.text } : null;
}

function extractNumbers(challenge) {
  const lines = [];
  for (const s of challenge.sections) {
    for (const line of s.text.split('\n')) {
      if (/\d/.test(line) && !/^Sources?:/i.test(line)) lines.push(line.replace(/^•\s*/, '').trim());
    }
  }
  return [...new Set(lines)].slice(0, 30);
}

const items = {};
const challenges = site.challenges.map(challenge => {
  const base = curated.items[challenge.key] || heuristic(challenge);
  const item = {
    ...base,
    key: challenge.key,
    assessmentSource: base.needsReview ? 'auto' : 'curated',
    priority: computePriority(base),
    tier: tierFor(computePriority(base)),
    requirements: extractSection(challenge, /Key Requirements/i),
    pilotMeasures: extractSection(challenge, /Expected Outcome/i),
    resources: extractSection(challenge, /Resources/i),
    timeline: extractSection(challenge, /Pilot Timeline/i),
    numbers: extractNumbers(challenge),
    related: relatedMap.get(challenge.key) || [],
  };
  // For an item with no curated relationship, add up to two strong tag-overlap links.
  if (item.related.length === 0) {
    const scored = site.challenges
      .filter(c => c.key !== challenge.key)
      .map(c => {
        const other = curated.items[c.key] || heuristic(c);
        const a = new Set([...(base.domainTags || []), ...(base.techTags || [])]);
        const b = new Set([...(other.domainTags || []), ...(other.techTags || [])]);
        const inter = [...a].filter(x => b.has(x)).length;
        const union = new Set([...a, ...b]).size || 1;
        return { c, score: inter / union, shared: [...a].filter(x => b.has(x)) };
      })
      .filter(x => x.score >= 0.2)
      .sort((x, y) => y.score - x.score)
      .slice(0, 2);
    item.related = scored.map(x => ({
      key: x.c.key,
      reason: `Shared themes: ${x.shared.slice(0, 4).join(', ')}. Possible reusable components or transferable approach.`,
      auto: true,
    }));
  }
  items[challenge.key] = item;
  return { ...challenge, assessmentKey: challenge.key };
});

// Sanity checks: every scraped challenge has one assessment, and every
// curated entry matches a scraped challenge.
const missing = site.challenges.filter(c => !items[c.key]).map(c => c.key);
const orphaned = Object.keys(curated.items).filter(k => !items[k]);
const autoAssessed = Object.values(items).filter(i => i.assessmentSource === 'auto').map(i => i.key);

const output = {
  meta: {
    ...curated.meta,
    generatedAt: new Date().toISOString(),
    sourceSiteScrapedAt: site.meta?.scrapedAt,
    challengesAssessed: Object.keys(items).length,
    curated: Object.values(items).filter(i => i.assessmentSource === 'curated').length,
    auto: autoAssessed.length,
    missingAssessments: missing,
    orphanedAssessments: orphaned,
  },
  formula: FORMULA,
  tiers: FORMULA.tiers,
  relatedPairs: pairs,
  items,
};

await fs.writeFile(path.join(DATA, 'assessments.json'), JSON.stringify(output, null, 2) + '\n');

console.log(`Assessed ${Object.keys(items).length} challenges (${output.meta.curated} curated, ${autoAssessed.length} auto).`);
if (missing.length) console.log('Missing assessments:', missing.join(', '));
if (orphaned.length) console.log('Curated entries not in current site:', orphaned.join(', '));
