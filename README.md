# KAMA Decision Desk

A local, offline-browsable dashboard for the 21 published KAMA Ethiopia innovation challenges. It combines the scraped enterprise briefs with a labelled AI assessment, then re-scores every challenge against a profile you control.

Nothing is sent to a third party. The dashboard is a small Node server plus vanilla HTML/CSS/JS with no build step, no CDN and no external runtime dependencies.

> **Personal decision aid, not an official KAMA product.** The brief text and programme facts are scraped from the public [apply.kama.et](https://apply.kama.et) portal. Scores are AI judgements, not KAMA scores. Always check the original brief and the current programme pages before applying.

---

## Quick start

Requirements: Node.js 18+ and a Chromium/Chrome binary (only needed for re-scraping; the captured data and dashboard work without it).

```bash
cd /home/ken/Projects/kama
npm install
npm start
```

Open **http://127.0.0.1:4173**.

The repository already contains a complete capture:

| Captured | Count |
|---|---|
| Enterprise partners | 8 |
| Published challenges | 21 |
| Challenge brief PDFs | 20 (EEU “Know every transformer’s load” has no PDF button on the site) |
| FAQ answers | 22 |
| Curated AI assessments | 21 (plus 23 related-challenge pairs) |
| Programme / legal pages archived | 10 |

To use a different port:

```bash
PORT=4174 npm start
```

---

## The one-screen view

- **Challenges** — sortable, filterable table or card view. Sort by priority, fit, reward, effort, difficulty, competition, decision or title. Filter by enterprise, tier, decision, domain/tech tag, minimum fit, or full-text search. The right rail lets you drag the priority weights and immediately re-ranks everything.
- **Challenge detail** — the full scraped brief (context, pilot measures, requirements, enterprise resources, timeline), the AI assessment and its reasoning, risks, related challenges, the priority maths, your fit breakdown, notes, decision buttons, the official apply link, the archived PDF and the original captured text.
- **Shortlist** — Applying / Shortlisted / Skipped board with persistent notes, a one-application rule warning, a plan-vs-programme checklist (hours, immersion, citizenship, full-time pilot founder), high-fit suggestions, and an export of your decisions.
- **Compare** — up to four challenges side by side: scores, requirements, pilot measures, resources, risks, tags and notes.
- **Enterprises** — all eight partners with scale facts, descriptions, their challenges and links to the source pages.
- **Programme** — distilled timeline, three tracks, eligibility, application steps, evaluation weights, support, post-selection commitments, risks/discrepancies, unknowns and the full FAQ.
- **Profile** — quick fields plus the raw `profile.json` editor; every save immediately recomputes fit scores.
- **Changes** — what the latest refresh added, removed or changed, with a note on what is preserved.
- **Search** — press `Ctrl/⌘ + K` (or `/`) to search every challenge, enterprise, programme rule, risk and FAQ answer. Arrow keys navigate, Enter opens, Esc closes.

To hand one or more complete challenge records to an external AI, run `npm run export` — see [Exporting a challenge for an AI](#exporting-a-challenge-for-an-ai).

Decisions, notes, compare selections, sort settings and priority weights are stored in `state.json` (and mirrored to browser local storage). The scraper never writes either file.

---

## Refreshing the data

```bash
npm run refresh
```

This runs:

1. `scripts/crawl.mjs` — headless Chromium visits the programme pages, the eight enterprise pages, all challenge pages, opens each brief modal, downloads the 20 available PDFs, archives raw HTML, records network behaviour, verifies 8 enterprises / 21 challenges, and writes `data/site.json` plus `data/changes.json`.
2. `scripts/analyze.mjs` — merges the curated assessment in `analysis/assessments.json` with the new scrape, adds heuristic placeholders for new/renamed challenges, expands related pairs symmetrically, computes default priority/tier, and writes `data/assessments.json`.

The refresh does **not** touch `profile.json` or `state.json`. Re-open or reload the dashboard to see the result.

Useful variants:

```bash
npm run crawl      # re-scrape only
npm run analyze    # rebuild data/assessments.json from the current scrape + curated analysis
KAMA_DELAY_MS=1500 npm run refresh   # slower, more polite crawl
KAMA_CHROME=/usr/bin/chromium npm run refresh
```

The crawler looks for Chromium in this order: `KAMA_CHROME`, the Playwright cache under `~/.cache/ms-playwright`, then common system paths (`/usr/bin/chromium`, `google-chrome`, Snap, macOS Chrome). If none is found, install Chromium or point `KAMA_CHROME` at a binary.

If a challenge brief changes, the dashboard flags it on the **Changes** page, but its curated scores stay as they are until you review `analysis/assessments.json` and run `npm run analyze`. A brand-new challenge gets an obvious `auto` placeholder with `needsReview: true`.

---

## Exporting a challenge for an AI

```bash
npm run export
```

This opens an interactive menu of all 21 challenges, ordered by the current priority score, and asks you to pick one or more:

```text
KAMA challenge export — choose one or more

   1. [S]  78.0  fit  78  EAG-01   Every connecting bag seen in time
   2. [S]  78.0  fit  68  DBE-01   Trouble seen before a missed payment
   ...
Select challenge numbers: 1,4,7-9
```

It writes **one self-contained JSON file per selected challenge** to `exports/`. The menu numbers are priority-sorted positions, not the official per-enterprise challenge numbers.

Non-interactive forms:

```bash
npm run export -- --select 1,4,7-9   # numbers from the current menu
npm run export -- --all              # all 21
npm run export -- --out ./for-ai     # choose the output directory
npm run export -- --no-pdf-text      # skip PDF text extraction
```

Each file is named `<enterprise>--<challenge-title>.json` and contains:

| Section | Contents |
|---|---|
| `challenge` | Every scraped field: title, question, summary, ordered sections, original text, article text, section HTML, apply/source links, PDF metadata, capture time and content hash |
| `assessment` | The full curated 1–5 ratings, reasoning, risks, tags, solution sketch, related keys and derived priority/tier |
| `priority` / `fit` | Scores, weights, component breakdowns, tier cut-offs, fit reasons and eligibility warnings |
| `profileSnapshot` | The `profile.json` used to calculate fit |
| `portfolioContext` | All 21 challenges with priority, tier, fit and current decision, so the AI can compare alternatives |
| `enterprise` | The full enterprise record, page text, key facts and its other challenges |
| `relatedChallenges` | Related challenges with scores, tags, risks and the reason for the link |
| `programmeContext` | Distilled rules, timeline, eligibility, tracks, application steps, evaluation weights, support, risks, unknowns, full 22-item FAQ, official evaluation criteria and raw captured page text |
| `sourceDocuments` | Public URLs, archived HTML paths, full challenge PDF text, legal Terms/Privacy PDF text and local archive references |
| `meta` / `integrity` | Caveats, warnings, source timestamps, content hash and assessment provenance |
| `userContext` | Your current decision and note, if any |

The export uses the **current weights in `state.json`** for priority and the **current `profile.json`** for fit, so it matches what the dashboard shows. It only reads those files; it never writes them, and `npm run refresh` does not touch exports.

The files are large (about **320 KB each**) because they include the raw programme pages and PDF text. That is intentional: the JSON is meant to be complete enough for an AI to reason from without the dashboard. PDF text is extracted with `pdftotext`; charts, images and exact layout are not represented, so the archived PDF remains the visual source. If `pdftotext` is unavailable, the export still works and records the issue in `meta.warnings`; `--no-pdf-text` avoids the dependency. Review `userContext` before sharing an export externally — it contains your private notes and decisions.

---

## How the scores work

### 1. Priority score (AI-assessed inputs)

Each challenge is assessed on a 1–5 scale:

| Input | Meaning | Direction |
|---|---|---|
| Reward | Strategic upside, scale, procurement/reuse path | Higher is better |
| Effort | Person-weeks to a credible pilot MVP, before the fixed programme pilot | Higher is worse |
| Difficulty | Technical, regulatory, hardware or access difficulty | Higher is worse |
| Competition | How crowded or obvious the applicant pool is likely to be | Higher is worse |

Default weights: **reward 50, effort 20, difficulty 20, competition 10**. The formula is:

```text
priority = 100 × (wR·(reward/5) + wE·((6−effort)/5) + wD·((6−difficulty)/5) + wC·((6−competition)/5))
           ÷ (wR + wE + wD + wC)
```

Tier thresholds are fixed so they remain comparable when you move the weights:

```text
S ≥ 75   A ≥ 68   B ≥ 60   C < 60
```

The weights are editable in the dashboard rail and saved in `state.json`. They do not alter the underlying 1–5 assessments.

### 2. Fit for me (profile-driven, recomputed live)

```text
fit = 100 × (0.45 × skill match
           + 0.25 × domain interest
           + 0.18 × capacity
           + 0.12 × solo fit)
```

- **Skill match (45%)** — average of `profile.skills[tag] / 5` across the challenge’s tech tags. Missing tags score 0.
- **Domain interest (25%)** — average of `profile.interests[tag] / 5` across domain tags.
- **Capacity (18%)** — `min(1, hours/20 × (1 + 0.2×(teamSize−1) + 0.15×builderAI) × 4/(3+effort))`.
- **Solo fit (12%)** — for a solo applicant, `soloFriendly/5`; for a team, `0.5 + soloFriendly/10`.

Two eligibility penalties are applied on top: `×0.65` if the profile says you cannot attend the in-person immersion, and `×0.6` if you are applying solo and are not an Ethiopian citizen/legal resident. The detail page always shows the breakdown, the strongest and missing tags, and any eligibility warning.

Default fit weights are fixed so scores remain comparable. Edit the profile, not the weights, to change them.

### 3. Where the profile lives

`profile.json` is plain editable JSON:

```json
{
  "teamSize": 1,
  "availableHoursPerWeek": 20,
  "builderAI": true,
  "canAttendImmersion": true,
  "basedInEthiopia": true,
  "skills": { "api-integration": 5, "predictive-ml": 3, "iot": 1 },
  "interests": { "aviation": 5, "payments": 4, "agriculture": 3 }
}
```

Skill/interest values are 1–5. Keys match the tags shown on each challenge. The shipped file is a **placeholder** for a solo full-stack developer with a builder-AI workflow — replace it with your own background. The Profile page validates and writes this file through the local server and keeps a `profile.backup.json` of the previous version.

---

## Files

| Path | Purpose | Survives refresh? |
|---|---|---|
| `data/site.json` | Canonical scrape: 8 enterprises, 21 challenges, original text, sections, FAQ, evaluation, page archive index, verification, network notes | Rewritten |
| `data/assessments.json` | Merged assessment + default priority/tier + related links, generated from the scrape and curated file | Rewritten |
| `analysis/assessments.json` | Hand-curated AI scores, justifications, risks, tags and related pairs | Preserved |
| `data/programme.json` | Distilled programme essentials, rules, timeline, evaluation, risks and unknowns | Preserved (hand-maintained) |
| `data/changes.json` | Diff against the previous scrape | Rewritten |
| `data/pdfs/` | 20 challenge PDFs + legal PDFs | Refreshed |
| `data/raw/` | Raw HTML archive of programme and enterprise pages | Refreshed |
| `exports/` | Self-contained JSON exports, one per selected challenge | Preserved (not touched by refresh) |
| `profile.json` | Your skills, interests, time and eligibility | **Preserved** |
| `state.json` | Decisions, notes, compare list, weights and view settings | **Preserved** |

`scripts/export.mjs` is the exporter described above. The remaining scripts in `scripts/` are early probes and are not part of the normal workflow.

The local server exposes only a small API:

```text
GET  /api/health
GET  /api/profile      PUT /api/profile
GET  /api/state        PUT /api/state
GET  /api/data/...     (read-only captured data)
GET  /pdfs/...         (archived briefs)
```

It binds to `127.0.0.1` by default. There is no authentication because it is intended for local single-user use; do not expose it to a network.

---

## What the programme actually requires

These points drive the dashboard’s warnings and are worth reading before you choose a challenge:

- **One application per team per cycle.** Track 1A responds to **one** published challenge. The “Applying” status is deliberately limited to one, with a confirmation before replacing it.
- **Applications close 7 January 2027.** This is the application deadline only; nothing has to be built by then.
- **Core programme ≈ 6–8 months:** 4-week in-person immersion in Addis Ababa + 12-week pilot + 3-month commercialisation, with optional 3–12 months of post-support.
- **Commitment:** at least one member commits 20 hrs/week during immersion (track cards say for the full programme), and at least one founder must be full-time for the 12-week pilot. Up to three members can attend the immersion.
- **Eligibility:** 18+; Ethiopian citizen or legal resident; a team needs at least one Ethiopian citizen; a foreign-registered startup needs an Ethiopian co-founder. No registered company is required. Registered startups must be under five years old and operating in Ethiopia.
- **No fee, no equity.** Pilot resource support is not quantified on the public site. A pilot does **not** guarantee procurement or a contract.
- **IP:** founders retain pre-existing IP; pilot licensing/co-development terms are agreed before launch. Application materials themselves are treated as non-confidential by the Terms — see below.

Full details, sources and the exact evaluation weights are on the **Programme** page.

---

## Gaps and caveats

### Login-gated content

The signed-in application form was **not** accessed, because that would require creating an account. Consequently the exact **Venture Blueprint prompts S1–S7**, the **first-four-weeks plan P1–P4**, and the precise form fields are not captured. The public pages only say the Blueprint covers problem, solution, business model, market and team, and that the first-four-weeks plan is part of the response. The dashboard records this as an unknown rather than guessing.

### Not published at capture time

- Cohort start date, selection notification date and number of places.
- The value of “pilot resource support”.
- Application Clinic dates, times and recordings (the page said they would be posted).
- A public JSON API for challenge data. The portal is server-rendered Next.js; the only API responses observed were `/api/auth/get-session` and signed `/api/media` PDF responses.

### Site inconsistencies flagged, not silently resolved

- How-it-works shows a 5-step process and calls step 1 a “founder grit assessment”; the clinic/application pages show 8 steps with a numerical/logical/situational/general-knowledge psychometric assessment. Challenge briefs mention S1–S7 + P1–P4.
- The FAQ and how-it-works describe double-blind evaluation; the Terms allow sharing materials with evaluators, partners and SOEs. Both can be true, but do not assume anonymity.
- Track cards say 20 hrs/week for the full programme; eligibility wording says 20 hrs/week during immersion. Plan for the heavier reading.

### The confidentiality conflict is important

The FAQ describes confidentiality protocols, but the **Terms of Use (Section 1)** say application materials are deemed **non-confidential**, create no fiduciary relationship, and that the programme may pursue similar or competing ideas; applicants waive related claims. Section 1.4 says not to submit source code, proprietary algorithms, unpatented blueprints or trade secrets. Treat the Terms as controlling and submit a high-level, non-confidential proposal. The dashboard surfaces this on the Programme page.

### Terms and scraping

The Terms (Section 5.1(b)) prohibit robots, scrapers and automated extraction from the portal. This project is a **local personal archive** built for one user’s decision-making, uses sequential requests with a delay, and is not redistributed. Re-check the current Terms before re-running the crawler; if automated access is not acceptable to you, use the existing capture or collect updates manually. The briefs, PDFs and marks remain the property of KAMA/EIH and the respective enterprises.

### AI assessment limits

The 21 assessments are one model’s judgement grounded in the public briefs, made on 1 December 2026. They are not official scores and can be wrong about feasibility, competition or enterprise intent. The “strong solution”, risks and related links are prompts for your own thinking, not recommendations. The original brief remains authoritative.

---

## Troubleshooting

**“The dashboard data did not load.”** Open it through `npm start`, not by double-clicking `index.html`; browsers block `fetch()` on `file://`. If data files are missing, run `npm run refresh`.

**No Chromium found.** Set `KAMA_CHROME` to a Chrome/Chromium executable, or install one. Test with:

```bash
KAMA_CHROME=/usr/bin/chromium npm run crawl
```

**Port already in use.** `PORT=4174 npm start`.

**A refresh found 21 changes after I edited the extractor.** That is expected when the extraction logic or section ordering changes; the next unchanged run should show zero. The current capture is clean: the last refresh reported 0 changes.

**I edited `analysis/assessments.json` but the dashboard still shows the old score.** Run `npm run analyze` (or `npm run refresh`), then reload.

**I want to start decisions over.** Stop the server, replace `state.json` with the baseline below (or delete it; the server recreates defaults on the next save), and reload. This does not affect `profile.json`.

```json
{
  "version": 1,
  "decisions": {},
  "notes": {},
  "compare": [],
  "settings": {
    "weights": { "reward": 50, "effort": 20, "difficulty": 20, "competition": 10 },
    "sort": "priority",
    "direction": "desc",
    "view": "table",
    "filters": { "enterprise": "all", "tier": "all", "decision": "all", "tag": "all", "minFit": 0, "search": "" }
  },
  "updatedAt": null
}
```

---

## Verification performed

- Live site reported 8 enterprises and 21 challenges; the capture contains 8 enterprises, 21 unique challenges, all 21 with source pages and original text.
- 20 challenge PDFs archived; the one missing PDF is confirmed absent from the public page, not a crawler failure.
- 22 FAQ answers, 10 programme/legal pages, legal PDFs and raw HTML archived.
- The last two scrapes were compared: the follow-up refresh produced **0 changes**, confirming stable extraction.
- All views, filters, decision transitions, notes, compare, profile save, search and mobile layout were exercised in headless Chromium with no console or page errors.
