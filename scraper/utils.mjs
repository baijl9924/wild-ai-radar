export const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        ...(options.headers || {}),
      },
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

export function cleanText(str = '') {
  return String(str)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeUrl(raw = '') {
  try {
    const u = new URL(raw);
    u.hash = '';
    for (const p of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ref', 'spm']) {
      u.searchParams.delete(p);
    }
    return u.toString().replace(/\/$/, '');
  } catch {
    return String(raw).trim();
  }
}

export function normalizeTitleForDedup(title = '') {
  return cleanText(title)
    .toLowerCase()
    .replace(/202[4-9]年?/g, '')
    .replace(/[「」『』【】\[\]()（）《》·•\-—–:：|｜,，.。!！?？'"“”‘’\s]/g, '');
}

export function tokenizeTitle(title = '') {
  const norm = normalizeTitleForDedup(title);
  const tokens = new Set();
  const latin = norm.match(/[a-z0-9]{2,}/g) || [];
  for (const w of latin) tokens.add(w);
  const cjk = norm.replace(/[a-z0-9]/g, '');
  for (let i = 0; i < cjk.length - 1; i++) {
    tokens.add(cjk.slice(i, i + 2));
  }
  if (cjk.length === 1) tokens.add(cjk);
  return tokens;
}

export function titleSimilarity(a, b) {
  const na = normalizeTitleForDedup(a);
  const nb = normalizeTitleForDedup(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length >= 6 && nb.length >= 6 && (na.includes(nb) || nb.includes(na))) {
    return 0.86;
  }
  const ta = tokenizeTitle(a);
  const tb = tokenizeTitle(b);
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) {
    if (tb.has(t)) inter++;
  }
  const union = ta.size + tb.size - inter;
  return union ? inter / union : 0;
}

export function stableId(prefix, seed) {
  let h = 2166136261;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${prefix}-${(h >>> 0).toString(36)}`;
}

const MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function toIsoEndOfDay(y, m, d, tz = '+08:00') {
  const yy = Number(y);
  const mm = String(Number(m)).padStart(2, '0');
  const dd = String(Number(d)).padStart(2, '0');
  if (!yy || Number(m) < 1 || Number(m) > 12 || Number(d) < 1 || Number(d) > 31) return null;
  return `${yy}-${mm}-${dd}T23:59:59${tz}`;
}

export function parseDateRange(text = '', tz = '+08:00') {
  const s = cleanText(text);
  if (!s) return { startDate: null, deadline: null };

  // ISO dates like 2026-11-18 ~ 2026-12-13 or 2026.11.18 - 2026.12.13
  const isoMatches = [...s.matchAll(/(202\d)[-\/.年](\d{1,2})[-\/.月](\d{1,2})/g)];
  if (isoMatches.length >= 2) {
    const [, y1, m1, d1] = isoMatches[0];
    const [, y2, m2, d2] = isoMatches[isoMatches.length - 1];
    return {
      startDate: `${y1}-${String(m1).padStart(2, '0')}-${String(d1).padStart(2, '0')}T00:00:00${tz}`,
      deadline: toIsoEndOfDay(y2, m2, d2, tz),
    };
  }
  if (isoMatches.length === 1) {
    const [, y, m, d] = isoMatches[0];
    return { startDate: null, deadline: toIsoEndOfDay(y, m, d, tz) };
  }

  // English dates like "Nov 9, 2026 – Jan 9, 2027" or "Nov 28 - Dec 15, 2026" or "Nov 28 - 29, 2026"
  const enFull = [...s.matchAll(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s*(202\d))?/gi)];
  const yearFallback = (s.match(/202\d/g) || []).slice(-1)[0];
  if (enFull.length >= 2) {
    const first = enFull[0];
    const last = enFull[enFull.length - 1];
    const m1 = MONTH_MAP[first[1].toLowerCase().slice(0, 3)];
    const m2 = MONTH_MAP[last[1].toLowerCase().slice(0, 3)];
    const y2 = last[3] || yearFallback;
    const y1 = first[3] || (m1 > m2 && y2 ? String(Number(y2) - 1) : y2);
    return {
      startDate: y1 ? `${y1}-${String(m1).padStart(2, '0')}-${String(first[2]).padStart(2, '0')}T00:00:00${tz}` : null,
      deadline: y2 ? toIsoEndOfDay(y2, m2, last[2], tz) : null,
    };
  }
  if (enFull.length === 1) {
    const [, mon, d1, y] = enFull[0];
    const m = MONTH_MAP[mon.toLowerCase().slice(0, 3)];
    const rangeDay = s.match(/\b\d{1,2}\s*[-–~]\s*(\d{1,2})(?:,?\s*(202\d))?/);
    const yr = (rangeDay && rangeDay[2]) || y || yearFallback;
    const endDay = rangeDay ? rangeDay[1] : d1;
    return {
      startDate: yr ? `${yr}-${String(m).padStart(2, '0')}-${String(d1).padStart(2, '0')}T00:00:00${tz}` : null,
      deadline: yr ? toIsoEndOfDay(yr, m, endDay, tz) : null,
    };
  }

  return { startDate: null, deadline: null };
}

export function estimatePrizeCny(text = '') {
  const s = cleanText(text).replace(/,/g, '');
  if (!s) return 0;

  // Match Chinese 万元 / 万 / W (e.g., 30W现金奖池, 10万美金)
  const wanMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:万|W|w)(?:元|人民币|奖|现金|总|美金|美元)?/);
  if (wanMatch) {
    const val = Number(wanMatch[1]) * 10000;
    if (/美金|美元|USD|\$/i.test(s.slice(Math.max(0, wanMatch.index - 4), (wanMatch.index || 0) + wanMatch[0].length + 6))) {
      return Math.round(val * 7.2);
    }
    return Math.round(val);
  }

  // Match USD / USDC / USDT / $
  const usdMatch =
    s.match(/(?:\$|USD[CT]?\s*)(\d+(?:\.\d+)?)(k|K)?/) ||
    s.match(/(\d+(?:\.\d+)?)(k|K)?\s*(?:美元|美金|USD|USDC|USDT)/i);
  if (usdMatch) {
    const mult = usdMatch[2] ? 1000 : 1;
    return Math.round(Number(usdMatch[1]) * mult * 7.2);
  }

  // Match TWD / NT$
  const twdMatch = s.match(/(?:NT\$|TWD\s*)(\d+(?:\.\d+)?)(k|K)?/) || s.match(/(\d+(?:\.\d+)?)\s*(?:新台幣|新台币|TWD)/i);
  if (twdMatch) {
    const mult = twdMatch[2] ? 1000 : 1;
    return Math.round(Number(twdMatch[1]) * mult * 0.225);
  }

  // Match EUR / €
  const eurMatch = s.match(/(?:€|EUR\s*)(\d+(?:\.\d+)?)(k|K)?/);
  if (eurMatch) {
    const mult = eurMatch[2] ? 1000 : 1;
    return Math.round(Number(eurMatch[1]) * mult * 7.8);
  }

  // Match RMB / ¥ / 元
  const cnyMatch = s.match(/(?:¥|￥|RMB\s*|人民币\s*)(\d+(?:\.\d+)?)/) || s.match(/(\d{3,})\s*元/);
  if (cnyMatch) {
    return Math.round(Number(cnyMatch[1]));
  }

  return 0;
}

export function formatCnyApprox(cny = 0) {
  if (!cny || cny <= 0) return '';
  if (cny >= 10000) {
    const wan = Math.round((cny / 10000) * 10) / 10;
    return `约 ¥${wan}万`;
  }
  return `约 ¥${Math.round(cny).toLocaleString()}`;
}

export function detectFormat(text = '') {
  const s = cleanText(text).toLowerCase();
  const hasOnline = /线上|在线|online|remote|virtual|全程在官网|云端/.test(s);
  const hasOffline = /线下|现场|上海|北京|深圳|杭州|广州|佛山|青岛|重庆|成都|南京|苏州|香港|tokyo|san francisco|in-person/.test(s);
  if (/混合|hybrid|线上\+线下|线上线下/.test(s) || (hasOnline && hasOffline)) return 'hybrid';
  if (hasOnline) return 'online';
  if (hasOffline) return 'offline';
  return 'online';
}

export function detectNoCodeFriendly(text = '') {
  return /零代码|无代码|不限专业|零基础|不会写代码|不会敲代码|vibe\s*coding|qoder|coze|扣子|dify|秒哒|游点灵|创意愿望|beginner\s*friendly|no[- ]code|low[- ]code|低代码|全民|向善|好点子|aigc|图片创作|视频创作|短剧/i.test(text);
}

export function detectResourceSupport(text = '') {
  return /算力|token|积分|会员|内推|实习|绿卡|孵化|培育|nas|硬件|设备|credit|api|gpu|云资源|工位|基金/i.test(text);
}

export function inferTags(text = '', extraTags = []) {
  const s = cleanText(text);
  const tagSet = new Set(extraTags.map(cleanText).filter(Boolean));
  const rules = [
    [/agent|智能体|agentic/i, 'Agent'],
    [/\bmcp\b|skill|skills/i, 'MCP / Skill'],
    [/vibe\s*coding|ai\s*coding|编程|qoder|trae|cursor|灵码/i, 'Vibe Coding'],
    [/黑客松|hackathon/i, '黑客松'],
    [/公益|向善|for\s*good|social\s*good|无障碍|环保|养老/i, 'AI向善'],
    [/高校|大学生|校园|student|campus/i, '高校友好'],
    [/\bopc\b|一人公司|独立开发|indie|变现|支付|payathon/i, '独立开发/变现'],
    [/游戏|game/i, 'AI游戏'],
    [/硬件|机器人|具身|nas|iot|嵌入式|robotics/i, '硬件/具身'],
    [/绘画|图像|视频|音乐|短剧|aigc|视觉/i, 'AIGC创作'],
    [/开源|open\s*source|pr|贡献/i, '开源赏金'],
  ];
  for (const [re, label] of rules) {
    if (re.test(s)) tagSet.add(label);
  }
  return [...tagSet].slice(0, 6);
}

export function computeNicheScore(item) {
  let score = 52;
  const reasons = [];
  const fullText = `${item.title} ${item.summary} ${item.organizer} ${item.prizeText} ${(item.tags || []).join(' ')}`;

  // 1. Source obscurity boost
  const sourceIds = (item.sources || []).map((s) => s.id);
  if (sourceIds.includes('manual')) {
    score += 18;
    reasons.push('人工挖掘信息差');
  } else if (sourceIds.some((id) => ['atomgit', 'howfun', 'ye4wzp', 'aivs_live', 'aibetas', 'shejijingsai', 'zcool', '52jingsai', '1zj', 'newunivs', 'hackertrip', 'huodongxing', 'lianpu', 'waytoagi', 'aitop100', 'bhuntr'].includes(id))) {
    score += 15;
    reasons.push('垂直野生源头');
  } else if (sourceIds.some((id) => ['aicontest', 'github_bounties', 'drivendata', 'taikai', 'hackerearth', 'qbitai', 'v2ex', 'hackernews', 'devto', 'lablab', 'juejin', 'superteam', 'hackquest'].includes(id))) {
    score += 14;
    reasons.push('论坛/核验/小赏金');
  } else if (sourceIds.some((id) => ['devpost', 'mlh'].includes(id))) {
    score += 8;
    reasons.push('海外信息差');
  } else if (sourceIds.some((id) => ['datafountain', 'tencent'].includes(id))) {
    score += 6;
    reasons.push('垂直行业赛');
  }

  // 2. Participant count signal (low participants = huge opportunity!)
  const tags = item.tags || [];
  const isFakeCash = Boolean(item.isFakeCash) || tags.includes('仅代金券/非现金');
  const isRestricted = tags.includes('资格受限');

  if (typeof item.participantsCount === 'number' && item.participantsCount >= 0) {
    if (item.participantsCount <= 15 && !isFakeCash && !isRestricted) {
      score += 22;
      reasons.push(`极低竞争(仅${item.participantsCount}人)`);
    } else if (item.participantsCount <= 35 && !isFakeCash) {
      score += 18;
      reasons.push(`低竞争(仅${item.participantsCount}人参与)`);
    } else if (item.participantsCount <= 150) {
      score += 11;
      reasons.push(`竞争适中(${item.participantsCount}人)`);
    } else if (item.participantsCount >= 1000) {
      score -= 14;
    }
  }

  // Penalize fake-cash credit traps & restricted partner/regional contests
  if (isFakeCash) {
    score -= 18;
    reasons.push('非现金/仅代金券');
  }
  if (isRestricted) {
    score -= 16;
    reasons.push('资格受限');
  }

  // 3. Frontier / Wild keywords
  if (/\bmcp\b|skills?|vibe\s*coding|opc|一人公司|agentic|payathon|ai\s*nas/i.test(fullText)) {
    score += 11;
    reasons.push('前沿新赛道');
  }
  if (/首届|第一届|s1|共创|探索|向善|公益|好事|涌现|野生/i.test(fullText)) {
    score += 8;
    reasons.push('首届/共创型');
  }

  // 4. Huge traditional national contest penalty (still useful, just less "niche")
  if (/全国大学生|国家级|教育部|挑战杯|互联网\+|蓝桥杯/i.test(fullText)) {
    score -= 18;
  }

  // 5. Moderate prize sweet spot (too huge = pros swarm; sweet spot = easier win)
  if (item.prizeAmountCny > 0 && item.prizeAmountCny <= 150000) {
    score += 6;
    reasons.push('中小奖池不卷');
  }

  // Optional explicit boost from manual curation
  if (typeof item.nicheBoost === 'number') {
    score += Math.round(item.nicheBoost * 0.4);
  }

  return {
    nicheScore: Math.max(15, Math.min(98, Math.round(score))),
    nicheReasons: reasons.slice(0, 3),
  };
}
