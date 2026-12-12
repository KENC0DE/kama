#!/usr/bin/env node
/**
 * Tiny local server for the KAMA decision dashboard.
 * No dependencies. Serves static files and two editable JSON files:
 *   profile.json  — your skills / time / interests
 *   state.json    — shortlist, decisions, notes, UI settings
 *
 * Usage: npm start   (or: node server.js --port 4173)
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const PROFILE = path.join(ROOT, 'profile.json');
const STATE = path.join(ROOT, 'state.json');
const PORT = Number(process.env.PORT || process.argv.find(a => a.startsWith('--port='))?.split('=')[1] || 4173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const DEFAULT_STATE = {
  version: 1,
  decisions: {},
  notes: {},
  compare: [],
  settings: {
    weights: { reward: 50, effort: 20, difficulty: 20, competition: 10 },
    sort: 'priority',
    direction: 'desc',
    view: 'table',
    filters: { enterprise: 'all', tier: 'all', decision: 'all', tag: 'all', minFit: 0, search: '' },
  },
  lastVisited: null,
  updatedAt: null,
};

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function readJson(file, fallback = null) {
  try {
    const raw = await fs.readFile(file, 'utf8');
    return { value: JSON.parse(raw), raw };
  } catch (err) {
    if (fallback !== null && err.code === 'ENOENT') return { value: fallback, raw: null };
    throw err;
  }
}

async function writeJsonAtomic(file, value) {
  const tmp = `${file}.tmp-${process.pid}`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2) + '\n');
  await fs.rename(tmp, file);
}

async function readBody(req, limit = 1_000_000) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('Request body too large');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function safeJoin(base, requestPath) {
  const decoded = decodeURIComponent(requestPath.split('?')[0]);
  const resolved = path.resolve(base, '.' + decoded);
  if (!resolved.startsWith(path.resolve(base) + path.sep) && resolved !== path.resolve(base)) return null;
  return resolved;
}

async function serveFile(res, file) {
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile()) return send(res, 404, 'Not found', 'text/plain');
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' || ext === '.json' ? 'no-cache' : 'public, max-age=3600',
      'Content-Length': stat.size,
    });
    fsSync.createReadStream(file).pipe(res);
  } catch {
    send(res, 404, 'Not found', 'text/plain');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;

  try {
    if (req.method === 'GET' && p === '/api/profile') {
      const { value, raw } = await readJson(PROFILE);
      return send(res, 200, JSON.stringify({ profile: value, mtime: (await fs.stat(PROFILE)).mtimeMs, raw }));
    }

    if (req.method === 'PUT' && p === '/api/profile') {
      const body = await readBody(req);
      const next = body.profile ?? body;
      if (!next || typeof next !== 'object' || Array.isArray(next)) throw new Error('Profile must be a JSON object');
      if (typeof next.teamSize !== 'number' || next.teamSize < 1) throw new Error('teamSize must be a number >= 1');
      if (typeof next.availableHoursPerWeek !== 'number' || next.availableHoursPerWeek < 0) throw new Error('availableHoursPerWeek must be a number >= 0');
      if (!next.skills || typeof next.skills !== 'object') throw new Error('skills must be an object');
      if (!next.interests || typeof next.interests !== 'object') throw new Error('interests must be an object');
      // Keep a one-step backup before overwriting a hand-edited file.
      try { await fs.copyFile(PROFILE, PROFILE.replace(/\.json$/, '.backup.json')); } catch {}
      await writeJsonAtomic(PROFILE, next);
      return send(res, 200, JSON.stringify({ ok: true, profile: next, mtime: (await fs.stat(PROFILE)).mtimeMs }));
    }

    if (req.method === 'GET' && p === '/api/state') {
      const { value } = await readJson(STATE, DEFAULT_STATE);
      return send(res, 200, JSON.stringify(value));
    }

    if (req.method === 'PUT' && p === '/api/state') {
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('State must be a JSON object');
      if (body.decisions && typeof body.decisions !== 'object') throw new Error('decisions must be an object');
      if (body.notes && typeof body.notes !== 'object') throw new Error('notes must be an object');
      for (const [key, note] of Object.entries(body.notes || {})) {
        if (typeof note !== 'string') throw new Error(`note for ${key} must be a string`);
        if (note.length > 20_000) throw new Error(`note for ${key} is too long`);
      }
      const next = { ...DEFAULT_STATE, ...body, updatedAt: new Date().toISOString() };
      await writeJsonAtomic(STATE, next);
      return send(res, 200, JSON.stringify({ ok: true, updatedAt: next.updatedAt }));
    }

    if (req.method === 'GET' && p === '/api/health') {
      return send(res, 200, JSON.stringify({ ok: true, time: new Date().toISOString() }));
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return send(res, 405, JSON.stringify({ error: 'Method not allowed' }));
    }

    if (p === '/pdfs' || p.startsWith('/pdfs/')) {
      const file = safeJoin(path.join(DATA, 'pdfs'), p.slice('/pdfs'.length));
      if (!file) return send(res, 403, 'Forbidden', 'text/plain');
      return serveFile(res, file);
    }

    if (p === '/data' || p.startsWith('/data/')) {
      const file = safeJoin(DATA, p.slice('/data'.length));
      if (!file) return send(res, 403, 'Forbidden', 'text/plain');
      return serveFile(res, file);
    }

    const requestPath = p === '/' ? '/index.html' : p;
    const file = safeJoin(PUBLIC, requestPath);
    if (!file) return send(res, 403, 'Forbidden', 'text/plain');
    return serveFile(res, file);
  } catch (err) {
    console.error(err);
    return send(res, 400, JSON.stringify({ error: err.message }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\nKAMA decision dashboard: http://${HOST}:${PORT}\n`);
  console.log('  Edit profile.json or use the Profile page. Decisions are saved to state.json.');
  console.log('  Re-scrape with: npm run refresh\n');
});
