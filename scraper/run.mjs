import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAllScrapers } from './index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANUAL_PATH = path.join(ROOT, 'data', 'manual-submissions.json');
const OUT_PATH = path.join(ROOT, 'public', 'data', 'events.json');

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function main() {
  console.log('[Wild AI Radar] Starting multi-source scrape...');
  const previous = await readJsonSafe(OUT_PATH, { events: [] });
  const manual = await readJsonSafe(MANUAL_PATH, []);

  const result = await runAllScrapers({
    previousEvents: previous.events || [],
    manualSubmissions: manual,
  });

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(result, null, 2), 'utf8');

  console.log(
    `[Wild AI Radar] Done in ${result.durationMs}ms: ${result.stats.total} events (${result.stats.dedupedCount} merged duplicates, ${result.stats.newlyDiscoveredCount} new).`,
  );
  for (const s of result.sources) {
    console.log(`  - ${s.name} [${s.status}]: ${s.count} items (${s.latencyMs}ms)${s.error ? ` -> ${s.error}` : ''}`);
  }
}

main().catch((err) => {
  console.error('[Wild AI Radar] Fatal error:', err);
  process.exit(1);
});
