import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const jsonPath = path.join(repoRoot, "data", "channel-registry.json");
const csvPath = path.join(repoRoot, "data", "channel-registry.csv");

const FORBIDDEN_PATTERNS = ["hk2", "jp-any", "47.238", "103.230", "baiji", "3210"];

function loadRegistry() {
  return JSON.parse(fs.readFileSync(jsonPath, "utf8"));
}

function escapeCsv(v) {
  const s = String(v ?? "");
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function extractDomain(url) {
  if (!url || !url.startsWith("http")) return "";
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function checkPrivacy(rawText) {
  const lower = rawText.toLowerCase();
  const hits = FORBIDDEN_PATTERNS.filter((p) => lower.includes(p));
  if (hits.length > 0) {
    throw new Error(`Privacy scan failed! Forbidden token(s): ${hits.join(", ")}`);
  }
}

function cmdFrontier() {
  const reg = loadRegistry();
  const knownDomains = new Set();
  for (const ch of reg.channels || []) {
    const d = extractDomain(ch.url);
    if (d) knownDomains.add(d);
  }
  const pending = (reg.unexplored_frontiers || []).filter((f) => f.status !== "explored");
  const todayTargets = pending.slice(0, 3);

  console.log(`=== 渠道拓荒简报（禁止原地重复扫老渠道） ===`);
  console.log(`已入库渠道总数: ${(reg.channels || []).length} | 已覆盖域名数: ${knownDomains.size}`);
  console.log(`待拓荒队列剩余: ${pending.length} 个方向\n`);

  if (todayTargets.length === 0) {
    console.log("【提示】预设拓荒队列已全部探完！请在本次运行中自主生成 3 个全新的冷门地域/行业/海外语种拓荒方向并追加到 unexplored_frontiers。");
  } else {
    console.log("【今日优先拓荒方向（从中挖出表里没有的全新渠道 + 新比赛）】:");
    for (const f of todayTargets) {
      console.log(`- [${f.id}] ${f.area} (${f.channel_kind})`);
      for (const q of f.search_angles || []) {
        console.log(`    检索角度: ${q}`);
      }
    }
  }

  console.log("\n【最近 10 个已入库渠道（请避开重复）】:");
  for (const ch of (reg.channels || []).slice(-10)) {
    console.log(`- ${ch.id} | ${ch.added_at} | ${ch.name} | ${ch.url}`);
  }
}

function cmdSync() {
  const reg = loadRegistry();
  const channels = reg.channels || [];

  // Deduplicate by normalized URL or name while preserving order
  const seen = new Set();
  const deduped = [];
  for (const c of channels) {
    const key = (c.url && c.url.startsWith("http"))
      ? c.url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "")
      : String(c.name || "").trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(c);
  }
  reg.channels = deduped;

  const today = new Date().toISOString().slice(0, 10);
  reg.meta = {
    ...(reg.meta || {}),
    version: 2,
    updated_at: today,
    total_channels: deduped.length,
    p0_count: deduped.filter((c) => c.priority === "P0").length,
    p1_count: deduped.filter((c) => c.priority === "P1").length,
    p2_count: deduped.filter((c) => c.priority === "P2").length,
    recommend_adapter_count: deduped.filter((c) => c.recommend_adapter).length,
    pending_frontiers: (reg.unexplored_frontiers || []).filter((f) => f.status !== "explored").length,
  };

  const outJson = JSON.stringify(reg, null, 2) + "\n";
  checkPrivacy(outJson);
  fs.writeFileSync(jsonPath, outJson, "utf8");

  const headers = [
    "id",
    "added_at",
    "priority",
    "status",
    "channel_type",
    "region",
    "name",
    "url",
    "focus_tracks",
    "discovery_method",
    "has_auto_adapter",
    "recommend_adapter",
    "contests_found_total",
    "last_checked",
    "notes",
  ];
  const lines = [headers.join(",")];
  for (const c of deduped) {
    const row = [
      c.id,
      c.added_at,
      c.priority,
      c.status,
      c.channel_type,
      c.region,
      c.name,
      c.url,
      Array.isArray(c.focus_tracks) ? c.focus_tracks.join(" / ") : c.focus_tracks || "",
      c.discovery_method,
      Boolean(c.has_auto_adapter),
      Boolean(c.recommend_adapter),
      c.contests_found_total ?? 0,
      c.last_checked || "",
      c.notes || "",
    ];
    lines.push(row.map(escapeCsv).join(","));
  }
  const outCsv = "\uFEFF" + lines.join("\r\n") + "\r\n";
  checkPrivacy(outCsv);
  fs.writeFileSync(csvPath, outCsv, "utf8");

  console.log(
    `SYNC OK: ${deduped.length} channels (P0=${reg.meta.p0_count}, P1=${reg.meta.p1_count}, P2=${reg.meta.p2_count}, pending_frontiers=${reg.meta.pending_frontiers}) -> JSON & CSV updated, 0 privacy leaks.`
  );
}

const arg = process.argv[2] || "--sync";
if (arg === "--frontier") {
  cmdFrontier();
} else if (arg === "--sync") {
  cmdSync();
} else {
  console.error("Usage: node scripts/sync-channel-registry.mjs [--frontier|--sync]");
  process.exit(1);
}
