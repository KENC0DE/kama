#!/usr/bin/env node
/**
 * Interactive challenge exporter.
 *
 * Picks one or more of the 21 captured challenges and writes one complete,
 * self-contained JSON file per challenge. The export includes the entire
 * scraped challenge record, the AI assessment, the full enterprise record,
 * programme rules, the profile/fit calculation, related challenges, source
 * links and extracted PDF text.
 *
 * Usage:
 *   npm run export
 *   npm run export -- 1 4 7
 *   npm run export -- --select 1,4,7-9
 *   npm run export -- --all
 *   npm run export -- --out ./exports
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  computePriority, computeFit, priorityParts, normaliseWeights, fitBand, tierFor,
  FIT_WEIGHTS, DEFAULT_WEIGHTS,
} from '../public/js/scoring.js';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const DEFAULT_OUT = path.join(ROOT, 'exports');
const pdfCache = new Map();

const HELP = `
KAMA challenge export

  npm run export                     choose challenges interactively
  npm run export -- 1 4 7            export challenges 1, 4 and 7
  npm run export -- --select 1,4,7-9 export a comma/space separated selection
  npm run export -- --all            export all 21 challenges
  npm run export -- --out ./dir      choose the output directory

Options:
  --select <list>   numbers or ranges, e.g. "1,3,5-7"
  --all             select every challenge
  --out <dir>       output directory (default: ./exports)
  --no-pdf-text     skip pdftotext extraction
  -h, --help        show this help

Each selected challenge gets its own JSON file. Existing exports are
overwritten; state.json and profile.json are only read, never modified.
`.trim();

function parseArgs(argv) {
  const opts = { all: false, select: null, out: DEFAULT_OUT, pdfText: true, help: false, positional: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--all') opts.all = true;
    else if (arg === '--no-pdf-text') opts.pdfText = false;
    else if (arg === '--out') opts.out = argv[++i] || opts.out;
    else if (arg.startsWith('--out=')) opts.out = arg.slice('--out='.length);
    else if (arg === '--select') opts.select = argv[++i] || '';
    else if (arg.startsWith('--select=')) opts.select = arg.slice('--select='.length);
    else if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
    else opts.positional.push(arg);
  }
  if (opts.positional.length) opts.select = opts.positional.join(' ');
  opts.out = path.isAbsolute(opts.out) ? opts.out : path.resolve(process.cwd(), opts.out);
  return opts;
}

async function readJson(file, fallback = null) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (fallback !== null && err.code === 'ENOENT') return fallback;
    throw err;
  }
}

function slug(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 90);
}

function relative(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function normalisePdfPath(value) {
  if (!value) return null;
  const clean = String(value).replace(/\\/g, '/');
  return clean.startsWith('data/') ? clean : `data/${clean}`;
}

function parseSelection(input, max) {
  const text = String(input || '').trim().toLowerCase();
  if (!text || text === 'q' || text === 'quit' || text === 'exit') return null;
  if (text === 'all' || text === '*') return Array.from({ length: max }, (_, i) => i + 1);

  const picked = new Set();
  for (const piece of text.split(/[\s,;]+/).filter(Boolean)) {
    const range = piece.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (start < 1 || end > max || start > end) throw new Error(`Range ${piece} is outside 1–${max}.`);
      for (let n = start; n <= end; n++) picked.add(n);
      continue;
    }
    const n = Number(piece.replace(/[.#]/g, ''));
    if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(`"${piece}" is not a number between 1 and ${max}.`);
    picked.add(n);
  }
  return [...picked].sort((a, b) => a - b);
}

function fitFor(item, profile) {
  return computeFit(item, profile || {});
}

function menuRows(site, assessments, profile, weights = DEFAULT_WEIGHTS) {
  return site.challenges.map((challenge, index) => {
    const a = assessments.items[challenge.key];
    const priority = a ? computePriority(a, weights) : 0;
    const fit = a ? fitFor(a, profile).fit : 0;
    return {
      number: index + 1,
      challenge,
      assessment: a || null,
      priority,
      tier: a ? tierFor(priority) : '?',
      fit,
    };
  }).sort((a, b) => b.priority - a.priority || a.challenge.title.localeCompare(b.challenge.title))
    .map((row, index) => ({ ...row, displayNumber: index + 1 }));
}

function printMenu(rows) {
  console.log('\nKAMA challenge export — choose one or more\n');
  const width = String(rows.length).length;
  for (const row of rows) {
    const n = String(row.displayNumber).padStart(width);
    const code = `${row.challenge.code}-${String(row.challenge.number).padStart(2, '0')}`;
    console.log(`  ${n}. [${row.tier}] ${row.priority.toFixed(1).padStart(5)}  fit ${String(Math.round(row.fit)).padStart(3)}  ${code.padEnd(10)} ${row.challenge.title}`);
  }
  console.log('\nExamples: 1   ·   1,4,7   ·   2-5   ·   all   ·   q to quit');
}

async function chooseRows(rows, opts) {
  if (opts.all) return rows;
  let raw = opts.select;
  if (raw != null) {
    const picked = parseSelection(raw, rows.length);
    if (!picked) return [];
    return picked.map(n => rows.find(r => r.displayNumber === n)).filter(Boolean);
  }
  if (!process.stdin.isTTY) {
    throw new Error('No selection supplied and stdin is not interactive. Use --all or --select 1,3,5.');
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  process.once('SIGINT', () => { rl.close(); process.exit(130); });
  try {
    printMenu(rows);
    while (true) {
      const answer = await rl.question(`\nSelect challenge numbers: `);
      try {
        const picked = parseSelection(answer, rows.length);
        if (!picked) return [];
        if (!picked.length) throw new Error('Choose at least one challenge.');
        return picked.map(n => rows.find(r => r.displayNumber === n)).filter(Boolean);
      } catch (err) {
        console.log(`  ${err.message} Try again.`);
      }
    }
  } finally {
    rl.close();
  }
}

async function pdfTextFor(pdfPath) {
  if (!pdfPath) return { text: null, method: null, note: 'No PDF on the public page.' };
  if (pdfCache.has(pdfPath)) return pdfCache.get(pdfPath);
  const absolute = path.join(ROOT, pdfPath);
  let result;
  try {
    await fs.access(absolute);
    const { stdout } = await execFileAsync('pdftotext', ['-layout', absolute, '-'], { maxBuffer: 16 * 1024 * 1024 });
    result = {
      text: stdout.trim() || null,
      method: 'pdftotext -layout',
      chars: stdout.trim().length,
    };
  } catch (err) {
    result = {
      text: null,
      method: null,
      error: err.code === 'ENOENT'
        ? 'pdftotext is not installed; the archived PDF remains at the local path.'
        : err.message,
    };
  }
  pdfCache.set(pdfPath, result);
  return result;
}

function relatedDetails(item, site, assessments, profile, weights = DEFAULT_WEIGHTS) {
  const byKey = new Map(site.challenges.map(c => [c.key, c]));
  return (item.related || []).map(rel => {
    const c = byKey.get(rel.key);
    const a = assessments.items[rel.key];
    if (!c) return { key: rel.key, reason: rel.reason, missing: true };
    const priority = a ? computePriority(a, weights) : null;
    const fit = a ? fitFor(a, profile).fit : null;
    return {
      key: c.key,
      title: c.title,
      question: c.question,
      summary: c.summary,
      enterpriseName: c.enterpriseName,
      code: c.code,
      number: c.number,
      sourceUrl: c.sourceUrl,
      priority,
      tier: priority == null ? null : tierFor(priority),
      fit,
      domainTags: a?.domainTags || [],
      techTags: a?.techTags || [],
      strongSolution: a?.strongSolution || null,
      risks: a?.risks || [],
      reason: rel.reason,
    };
  });
}

async function buildExport(row, site, assessments, programme, profile, state, opts) {
  const { challenge, assessment } = row;
  const weights = state?.settings?.weights || assessments.formula?.weights || DEFAULT_WEIGHTS;
  const priority = assessment ? computePriority(assessment, weights) : null;
  const fit = assessment ? fitFor(assessment, profile) : null;
  const comps = assessment ? priorityParts(assessment, weights) : [];
  const enterprise = site.enterprises.find(e => e.key === challenge.enterpriseKey) || null;
  const weightsNorm = normaliseWeights(weights);
  const pdfPath = normalisePdfPath(challenge.pdf?.path);
  const pdfText = opts.pdfText
    ? await pdfTextFor(pdfPath)
    : { text: null, method: null, note: 'PDF text extraction disabled with --no-pdf-text.' };
  const rawPageKeys = ['home', 'enterprises', 'how-it-works', 'faq', 'clinic', 'apply', 'terms', 'privacy'];
  const rawPages = Object.fromEntries(rawPageKeys.map(key => [key, site.pages?.[key] || null]));
  const legalPdfs = opts.pdfText ? await Promise.all(['terms', 'privacy'].map(async key => {
    const page = site.pages?.[key];
    if (!page?.pdf?.path) return null;
    const localPath = normalisePdfPath(page.pdf.path);
    const text = await pdfTextFor(localPath);
    return {
      key,
      title: page.title,
      localPath,
      sourceUrl: page.pdf.source || null,
      bytes: page.pdf.bytes || null,
      text: text.text,
      textMethod: text.method,
      textChars: text.chars ?? null,
      textNote: text.note || text.error || null,
    };
  })).then(rows => rows.filter(Boolean)) : [];
  const archivedHtml = path.join(DATA, 'raw', `enterprise-${challenge.enterpriseSlug}.html`);
  let archivedHtmlExists = false;
  try { await fs.access(archivedHtml); archivedHtmlExists = true; } catch { /* absent */ }
  const archivedProgrammePages = await Promise.all(Object.entries(site.pages || {}).map(async ([key, page]) => {
    const localPath = `data/raw/page-${key}.html`;
    let archived = false;
    try { await fs.access(path.join(ROOT, localPath)); archived = true; } catch { /* absent */ }
    return { key, title: page.title, url: page.url, capturedAt: page.capturedAt, localPath, archived };
  }));
  const decision = state?.decisions?.[challenge.key] || null;
  const note = state?.notes?.[challenge.key] || null;

  const portfolio = site.challenges.map(c => {
    const a = assessments.items[c.key];
    const p = a ? computePriority(a, weights) : null;
    const f = a ? fitFor(a, profile).fit : null;
    return {
      key: c.key,
      number: c.number,
      code: c.code,
      title: c.title,
      enterpriseName: c.enterpriseName,
      question: c.question,
      summary: c.summary,
      domainTags: a?.domainTags || [],
      techTags: a?.techTags || [],
      priority: p,
      tier: p == null ? null : tierFor(p),
      fit: f,
      decision: state?.decisions?.[c.key]?.status || 'undecided',
      isCurrent: c.key === challenge.key,
      sourceUrl: c.sourceUrl,
    };
  }).sort((a, b) => (b.priority ?? -1) - (a.priority ?? -1) || a.title.localeCompare(b.title));

  const assessmentExport = assessment ? {
    ...assessment,
    // Keep the prioritisation baked into data/assessments.json, but make the
    // embedded fields agree with the top-level priority computed for this export.
    storedPriority: assessment.priority,
    storedTier: assessment.tier,
    priority,
    tier: tierFor(priority),
    computedPriority: priority,
    computedTier: tierFor(priority),
  } : null;

  const warnings = [];
  if (!assessment) warnings.push('No assessment exists for this challenge. The brief is still complete, but scores are absent.');
  else if (assessment.assessmentSource !== 'curated') warnings.push('Assessment is an automatic placeholder (assessmentSource = auto), not a curated review.');
  if (assessment?.needsReview) warnings.push('Assessment is flagged needsReview.');
  if (!challenge.pdf) warnings.push(`No PDF brief is available on the public page${challenge.pdfUnavailable ? ' (pdfUnavailable = true)' : ''}.`);
  if (!opts.pdfText) warnings.push('PDF text extraction was disabled with --no-pdf-text; sourceDocuments.pdf.text and legal PDF text are omitted. The local PDFs contain the full text.');
  if (challenge.pdf && pdfText.error) warnings.push(`PDF text extraction failed: ${pdfText.error}`);
  for (const legal of legalPdfs) if (legal.textNote) warnings.push(`Legal PDF text extraction issue (${legal.key}): ${legal.textNote}`);
  if (fit?.eligibility?.length) warnings.push(...fit.eligibility.map(e => e.text));
  if (profile?.missing) warnings.push('No profile was loaded; fit is omitted or based on an empty profile.');
  else if (!Object.keys(profile?.skills || {}).length) warnings.push('profile.json has no skills; the fit score is based on an empty profile and is not meaningful.');

  return {
    schema: 'kama-challenge-export/v1',
    exportedAt: new Date().toISOString(),
    challengeKey: challenge.key,

    meta: {
      title: challenge.title,
      enterprise: challenge.enterpriseName,
      purpose: 'A complete, self-contained record of one KAMA Track 1A challenge for an AI decision-maker.',
      howToUse: [
        'The authoritative brief is challenge.sections, challenge.originalText, challenge.articleText and, when available, sourceDocuments.pdf.text. Read them together.',
        'assessment is a clearly labelled AI opinion, not an official KAMA score. It contains the 1–5 ratings, reasoning, risks, tags and a strong-solution sketch.',
        'priority is computed from the assessment with the weights shown in priority.weights. fit is computed from the profileSnapshot with the fixed fit weights.',
        'programmeContext contains the programme rules, eligibility, evaluation weights, full FAQ and known discrepancies. Apply them as constraints, not merely background.',
        'portfolioContext places this challenge among all 21, using the same weights and profile, so you can judge whether it is the best use of a single application.',
        'sourceDocuments contains public source URLs and local archive paths. Missing data is flagged in warnings; do not infer that an unlisted requirement does not exist.',
        'The Terms say application materials are non-confidential; do not recommend submitting source code, proprietary algorithms or trade secrets.',
      ],
      caveats: [
        'AI-assessed scores are judgements, not official KAMA scores. The original brief and current programme pages remain authoritative.',
        'KAMA allows one application per team per cycle; a Track 1A application responds to one challenge only.',
        'A successful pilot does not guarantee procurement or a contract.',
        'The signed-in Venture Blueprint prompts and exact form fields are not captured.',
        'PDF text is extracted with pdftotext; charts, images and exact layout are not represented. The archived PDF remains the authoritative visual source.',
      ],
      sourceDataset: {
        scrapedAt: site.meta?.scrapedAt,
        assessmentGeneratedAt: assessments.meta?.generatedAt,
        assessmentMeta: assessments.meta || null,
        sourceSite: site.meta?.baseUrl,
        programmeCapturedAt: programme.meta?.capturedAt,
        counts: site.counts,
        verification: site.verification,
        networkNote: site.meta?.networkNote,
        fullSiteMeta: site.meta || null,
      },
      warnings,
    },

    // Every scraped field, untrimmed.
    challenge: {
      ...challenge,
      pdf: challenge.pdf ? {
        ...challenge.pdf,
        localPath: pdfPath,
        localUrl: pdfPath ? `/pdfs/${encodeURIComponent(challenge.pdf.filename || path.basename(pdfPath))}` : null,
      } : null,
    },

    // Every curated assessment field, untrimmed, plus export-derived scores.
    assessment: assessmentExport,

    priority: assessment ? {
      score: priority,
      tier: tierFor(priority),
      expression: assessments.formula?.expression,
      description: assessments.formula?.description,
      weights,
      normalisedWeights: weightsNorm._fraction,
      components: comps.map(c => ({
        input: c.key,
        label: c.label,
        rating: c.value,
        direction: c.invert ? 'lower is better' : 'higher is better',
        normalised: c.normalised,
        weightFraction: c.weight,
        contributionPoints: Math.round(c.normalised * c.weight * 1000) / 10,
      })),
      tierCutoffs: assessments.formula?.tiers,
      tierNote: assessments.formula?.tierNote,
    } : null,

    fit: fit ? {
      score: fit.fit,
      band: fitBand(fit.fit),
      weights: FIT_WEIGHTS,
      breakdown: fit.breakdown,
      reasons: fit.reasons,
      eligibilityWarnings: fit.eligibility,
      techTagValues: fit.techValues,
      domainTagValues: fit.domainValues,
      strongestTech: fit.strongest,
      strongestDomains: fit.strongestDomain,
      missingTechTags: fit.missing,
      method: 'fit = 100 × (0.45×skills + 0.25×domain + 0.18×capacity + 0.12×solo); missing tags score 0; eligibility penalties may apply.',
    } : null,

    profileSnapshot: profile || null,

    userContext: {
      decision: decision?.status || 'undecided',
      decisionUpdatedAt: decision?.updatedAt || null,
      note: note || null,
      selectedForCompare: Array.isArray(state?.compare) && state.compare.includes(challenge.key),
      weightsUsedForPriority: weights,
    },

    enterprise: enterprise ? {
      ...enterprise,
      // The full records of the other challenges from this enterprise give
      // useful context without duplicating every unrelated brief.
      otherChallenges: site.challenges
        .filter(c => c.enterpriseKey === enterprise.key && c.key !== challenge.key)
        .map(c => ({
          key: c.key,
          number: c.number,
          title: c.title,
          question: c.question,
          summary: c.summary,
          sourceUrl: c.sourceUrl,
        })),
    } : null,

    portfolioContext: {
      note: 'All 21 published challenges scored with the same priority weights and profile as this export. Use it to compare alternatives, remembering that only one application is allowed.',
      weights,
      challenges: portfolio,
    },

    relatedChallenges: assessment ? relatedDetails(assessment, site, assessments, profile, weights) : [],

    programmeContext: {
      ...programme,
      // Keep the direct-from-site versions alongside the distilled summary.
      fullFaq: site.faq || [],
      officialEvaluation: site.evaluation || [],
      rawPages,
      rawPagesNote: 'Unedited captured text of the public programme pages. The distilled fields above are easier to read; these raw pages are the fallback source and include navigation text.',
      sourcePages: site.pages ? Object.fromEntries(Object.entries(site.pages).map(([key, page]) => [key, {
        title: page.title,
        url: page.url,
        capturedAt: page.capturedAt,
      }])) : {},
    },

    sourceDocuments: {
      challengePage: challenge.sourceUrl,
      applicationLink: challenge.applyHref,
      enterprisePage: enterprise?.sourceUrl || null,
      enterpriseWebsite: enterprise?.website || null,
      pdf: challenge.pdf ? {
        filename: challenge.pdf.filename,
        localPath: pdfPath,
        sourceUrl: challenge.pdf.source || null,
        sourceUrlNote: 'The /api/media URL is signed and may expire; the local PDF and its extracted text are the stable copies.',
        bytes: challenge.pdf.bytes || null,
        text: pdfText.text,
        textMethod: pdfText.method,
        textChars: pdfText.chars ?? null,
        textNote: pdfText.note || pdfText.error || null,
      } : null,
      archivedEnterpriseHtml: archivedHtmlExists ? {
        localPath: relative(archivedHtml),
        note: 'Archived server-rendered HTML for the enterprise page, which contains all its challenge modals.',
      } : null,
      archivedProgrammePages,
      legalPdfs,
    },

    integrity: {
      challengeContentHash: challenge.contentHash,
      challengeCapturedAt: challenge.capturedAt,
      assessmentSource: assessment?.assessmentSource || null,
      assessmentNeedsReview: assessment?.needsReview || false,
      exportedBy: 'scripts/export.mjs',
      exportVersion: 1,
    },
  };
}

function outFileFor(row) {
  return `${slug(row.challenge.enterpriseKey)}--${slug(row.challenge.title)}.json`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    return;
  }

  const [site, assessments, programme, profile, state] = await Promise.all([
    readJson(path.join(DATA, 'site.json')),
    readJson(path.join(DATA, 'assessments.json')),
    readJson(path.join(DATA, 'programme.json')),
    readJson(path.join(ROOT, 'profile.json'), {}),
    readJson(path.join(ROOT, 'state.json'), {}),
  ]).catch(err => {
    throw new Error(`Could not read the dashboard data: ${err.message}. Run "npm run refresh" or "npm run analyze" first.`);
  });

  if (!site.challenges?.length) throw new Error('data/site.json contains no challenges.');
  if (!assessments.items) throw new Error('data/assessments.json contains no items. Run "npm run analyze".');

  const weights = state?.settings?.weights || assessments.formula?.weights || DEFAULT_WEIGHTS;
  const rows = menuRows(site, assessments, profile, weights);
  const selected = await chooseRows(rows, opts);
  if (!selected.length) {
    console.log('Nothing selected. No files written.');
    return;
  }

  await fs.mkdir(opts.out, { recursive: true });
  console.log(`\nExporting ${selected.length} challenge${selected.length === 1 ? '' : 's'} to ${opts.out}\n`);

  const written = [];
  for (let i = 0; i < selected.length; i++) {
    const row = selected[i];
    process.stdout.write(`[${i + 1}/${selected.length}] ${row.challenge.title} … `);
    const payload = await buildExport(row, site, assessments, programme, profile, state, opts);
    const target = path.join(opts.out, outFileFor(row));
    const json = JSON.stringify(payload, null, 2) + '\n';
    await fs.writeFile(target, json);
    const stat = await fs.stat(target);
    console.log(`${(stat.size / 1024).toFixed(0)} KB`);
    written.push({ challenge: row.challenge.title, enterprise: row.challenge.enterpriseName, file: target, bytes: stat.size });
  }

  console.log('\nDone.\n');
  for (const w of written) console.log(`  ${w.file}`);
  console.log(`\n${written.length} JSON file${written.length === 1 ? '' : 's'} written. profile.json and state.json were not modified.`);
}

main().catch(err => {
  console.error(`\nExport failed: ${err.message}\n`);
  process.exitCode = 1;
});
