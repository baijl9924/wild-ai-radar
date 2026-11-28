import { inspectUrlMetadata, normalizeManualItem, runAllScrapers } from '../scraper/index.mjs';

interface KvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

interface AssetsLike {
  fetch(request: Request | string): Promise<Response>;
}

interface Env {
  ASSETS: AssetsLike;
  RADAR_KV?: KvLike;
}

interface ExecutionCtxLike {
  waitUntil(promise: Promise<unknown>): void;
}

interface ScheduledControllerLike {
  cron: string;
  scheduledTime: number;
}

const SNAPSHOT_KEY = 'radar:events:v1';
const MANUAL_KEY = 'radar:manual:v1';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function loadStaticSnapshot(env: Env, origin: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await env.ASSETS.fetch(new Request(`${origin}/data/events.json`));
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function loadManualList(env: Env): Promise<Record<string, unknown>[]> {
  if (!env.RADAR_KV) return [];
  try {
    const raw = await env.RADAR_KV.get(MANUAL_KEY);
    return raw ? (JSON.parse(raw) as Record<string, unknown>[]) : [];
  } catch {
    return [];
  }
}

async function performRefresh(env: Env, origin: string): Promise<Record<string, unknown>> {
  let previousEvents: unknown[] = [];
  if (env.RADAR_KV) {
    const prevRaw = await env.RADAR_KV.get(SNAPSHOT_KEY);
    if (prevRaw) {
      const parsed = JSON.parse(prevRaw) as { events?: unknown[] };
      previousEvents = parsed.events || [];
    }
  }
  if (previousEvents.length === 0) {
    const staticSnap = await loadStaticSnapshot(env, origin);
    if (staticSnap && Array.isArray(staticSnap.events)) {
      previousEvents = staticSnap.events;
    }
  }

  const manualSubmissions = await loadManualList(env);
  const result = (await runAllScrapers({
    previousEvents,
    manualSubmissions,
  })) as Record<string, unknown>;

  if (env.RADAR_KV) {
    await env.RADAR_KV.put(SNAPSHOT_KEY, JSON.stringify(result));
  }
  return result;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    try {
      if (request.method === 'GET' && url.pathname === '/api/health') {
        return jsonResponse({
          ok: true,
          mode: 'cloudflare-worker',
          hasKv: Boolean(env.RADAR_KV),
          time: new Date().toISOString(),
        });
      }

      if (request.method === 'GET' && url.pathname === '/api/events') {
        if (env.RADAR_KV) {
          const cached = await env.RADAR_KV.get(SNAPSHOT_KEY);
          if (cached) {
            return new Response(cached, {
              status: 200,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            });
          }
        }
        const staticSnap = await loadStaticSnapshot(env, url.origin);
        if (staticSnap) return jsonResponse(staticSnap);
        const fresh = await performRefresh(env, url.origin);
        return jsonResponse(fresh);
      }

      if (request.method === 'POST' && url.pathname === '/api/refresh') {
        const fresh = await performRefresh(env, url.origin);
        return jsonResponse(fresh);
      }

      if (request.method === 'POST' && url.pathname === '/api/parse-url') {
        const body = (await request.json()) as { url?: string };
        const meta = await inspectUrlMetadata(body.url || '');
        return jsonResponse({ ok: true, data: meta });
      }

      if (request.method === 'POST' && url.pathname === '/api/submit') {
        const body = (await request.json()) as Record<string, unknown>;
        if (!body.title || !body.url) {
          return jsonResponse({ ok: false, error: '请填写比赛标题和链接' }, 400);
        }
        const nowIso = new Date().toISOString();
        const item = normalizeManualItem({ ...body, addedAt: nowIso }, nowIso) as Record<string, unknown>;

        if (env.RADAR_KV) {
          const prevManual = await loadManualList(env);
          const nextManual = [item, ...prevManual.filter((m) => m.url !== item.url)];
          await env.RADAR_KV.put(MANUAL_KEY, JSON.stringify(nextManual));

          const prevSnapRaw = await env.RADAR_KV.get(SNAPSHOT_KEY);
          const prevSnap = prevSnapRaw
            ? (JSON.parse(prevSnapRaw) as { events?: Record<string, unknown>[]; stats?: Record<string, unknown>; sources?: unknown[] })
            : ((await loadStaticSnapshot(env, url.origin)) as { events?: Record<string, unknown>[]; stats?: Record<string, unknown>; sources?: unknown[] } | null) || { events: [], stats: {}, sources: [] };
          const nextEvents = [
            { ...item, nicheScore: 86, nicheReasons: ['人工挖掘信息差', '刚收录'] },
            ...(prevSnap.events || []).filter((e) => e.url !== item.url),
          ];
          const nextSnap = {
            ...prevSnap,
            generatedAt: nowIso,
            stats: { ...(prevSnap.stats || {}), total: nextEvents.length },
            events: nextEvents,
          };
          await env.RADAR_KV.put(SNAPSHOT_KEY, JSON.stringify(nextSnap));
          return jsonResponse({ ok: true, persisted: 'kv', item, snapshot: nextSnap });
        }

        return jsonResponse({
          ok: true,
          persisted: 'browser-only',
          item,
          note: '当前 Worker 未绑定 KV，已返回结构化条目供前端本地保存；绑定 RADAR_KV 后即可全局共享。',
        });
      }

      return env.ASSETS.fetch(request);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(JSON.stringify({ level: 'error', path: url.pathname, error: msg }));
      return jsonResponse({ ok: false, error: msg }, 500);
    }
  },

  async scheduled(controller: ScheduledControllerLike, env: Env, ctx: ExecutionCtxLike): Promise<void> {
    console.log(JSON.stringify({ level: 'info', event: 'cron_scrape_start', cron: controller.cron }));
    ctx.waitUntil(
      performRefresh(env, 'https://wild-ai-radar.workers.dev')
        .then((res) => {
          console.log(JSON.stringify({ level: 'info', event: 'cron_scrape_done', stats: res.stats }));
        })
        .catch((err) => {
          console.error(JSON.stringify({ level: 'error', event: 'cron_scrape_failed', error: String(err) }));
        }),
    );
  },
};
