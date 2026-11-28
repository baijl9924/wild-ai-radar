import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectUrlMetadata, normalizeManualItem, runAllScrapers } from '../scraper/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANUAL_PATH = path.join(ROOT, 'data', 'manual-submissions.json');
const OUT_PATH = path.join(ROOT, 'public', 'data', 'events.json');
const PORT = Number(process.env.API_PORT || 8787);

async function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const urlObj = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = urlObj.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, mode: 'local-api', time: new Date().toISOString() });
    }

    if (req.method === 'GET' && pathname === '/api/events') {
      const snapshot = await readJsonSafe(OUT_PATH, null);
      if (snapshot) return sendJson(res, 200, snapshot);
      const manual = await readJsonSafe(MANUAL_PATH, []);
      const fresh = await runAllScrapers({ previousEvents: [], manualSubmissions: manual });
      await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
      await fs.writeFile(OUT_PATH, JSON.stringify(fresh, null, 2), 'utf8');
      return sendJson(res, 200, fresh);
    }

    if (req.method === 'POST' && pathname === '/api/refresh') {
      const previous = await readJsonSafe(OUT_PATH, { events: [] });
      const manual = await readJsonSafe(MANUAL_PATH, []);
      const result = await runAllScrapers({
        previousEvents: previous.events || [],
        manualSubmissions: manual,
      });
      await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
      await fs.writeFile(OUT_PATH, JSON.stringify(result, null, 2), 'utf8');
      return sendJson(res, 200, result);
    }

    if (req.method === 'POST' && pathname === '/api/parse-url') {
      const body = await readBody(req);
      const meta = await inspectUrlMetadata(body.url || '');
      return sendJson(res, 200, { ok: true, data: meta });
    }

    if (req.method === 'POST' && pathname === '/api/submit') {
      const body = await readBody(req);
      if (!body.title || !body.url) {
        return sendJson(res, 400, { ok: false, error: '请填写比赛标题和链接' });
      }
      const nowIso = new Date().toISOString();
      const manual = await readJsonSafe(MANUAL_PATH, []);
      const item = normalizeManualItem({ ...body, addedAt: nowIso }, nowIso);
      const nextManual = [item, ...manual.filter((m) => m.url !== item.url)];
      await fs.mkdir(path.dirname(MANUAL_PATH), { recursive: true });
      await fs.writeFile(MANUAL_PATH, JSON.stringify(nextManual, null, 2), 'utf8');

      // Also inject immediately into events.json so UI updates instantly without waiting for full scrape
      const snapshot = await readJsonSafe(OUT_PATH, { events: [], sources: [], stats: {} });
      const existingEvents = snapshot.events || [];
      const mergedEvents = [
        { ...item, nicheScore: 86, nicheReasons: ['人工挖掘信息差', '刚收录'] },
        ...existingEvents.filter((e) => e.url !== item.url),
      ];
      const nextSnapshot = {
        ...snapshot,
        generatedAt: nowIso,
        stats: {
          ...(snapshot.stats || {}),
          total: mergedEvents.length,
        },
        events: mergedEvents,
      };
      await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
      await fs.writeFile(OUT_PATH, JSON.stringify(nextSnapshot, null, 2), 'utf8');
      return sendJson(res, 200, { ok: true, item, snapshot: nextSnapshot });
    }

    return sendJson(res, 404, { ok: false, error: 'Not found' });
  } catch (err) {
    console.error('[API Error]', err);
    return sendJson(res, 500, { ok: false, error: err?.message || 'Internal error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Wild AI Radar API] listening on http://127.0.0.1:${PORT}`);
});
