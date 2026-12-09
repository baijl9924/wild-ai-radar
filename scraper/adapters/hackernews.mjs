import {
  cleanText,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  formatCnyApprox,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'hackernews',
  name: 'Hacker News',
  url: 'https://news.ycombinator.com/',
  category: '海外极客论坛一手线索',
};

const CONTEST_TITLE_RE = /\b(hackathon|buildathon|challenge|competition|bounty|prize|contest)\b/i;
const AI_TOPIC_RE = /\b(ai|llm|agent|agents|mcp|ml|gpt|claude|gemini|model|coding|app|open[- ]source|time[- ]series|robotics)\b/i;
const SKIP_TITLE_RE = /(^ask hn:|netflix prize|compare & rank|projects|recap|winners|won |how i built|lessons|postmortem|why |hiring|who is hiring|bench|leaderboard)/i;

export async function scrapeHackerNews() {
  const queries = ['hackathon AI', 'AI challenge prize', 'agent competition'];
  const now = Date.now();
  const maxAgeMs = 35 * 86400 * 1000;
  const seen = new Set();
  const items = [];

  for (const q of queries) {
    const apiUrl = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=15`;
    const res = await fetchWithTimeout(apiUrl);
    if (!res.ok) continue;
    const json = await res.json();

    for (const h of json?.hits || []) {
      if (seen.has(h.objectID)) continue;
      seen.add(h.objectID);

      const title = cleanText(h.title);
      if (!title || SKIP_TITLE_RE.test(title)) continue;
      if (!CONTEST_TITLE_RE.test(title) || !AI_TOPIC_RE.test(title)) continue;

      const createdTs = Date.parse(h.created_at || '');
      if (!createdTs || now - createdTs > maxAgeMs) continue;

      const hnUrl = `https://news.ycombinator.com/item?id=${h.objectID}`;
      const url = h.url && /^https?:\/\//.test(h.url) ? h.url : hnUrl;
      const isCreditOnly = /\b(?:ai\s*)?credits?\b|play[- ]?money|virtual/i.test(title);
      const prizeAmountCny = isCreditOnly ? 0 : estimatePrizeCny(title);
      const usdMatch = title.match(/\$[\d,]+(?:\.\d+)?[kKmM]?/);
      const prizeText = isCreditOnly
        ? `[非现金/算力券] ${usdMatch ? `${usdMatch[0]} AI Credits` : 'API 算力额度（见 HN 原帖）'}`
        : usdMatch
          ? `${usdMatch[0]}（${formatCnyApprox(prizeAmountCny)}）`
          : '奖金 / 算力额度（见 HN 原帖）';

      items.push({
        id: stableId('hn', `hn-${h.objectID}`),
        title,
        url,
        organizer: `HN 极客发布 (@${h.author || 'builder'})`,
        region: 'overseas',
        format: 'online',
        location: 'Global Online (Hacker News)',
        startDate: h.created_at || null,
        deadline: null,
        dateText: `HN 发布于 ${String(h.created_at || '').slice(0, 10)}`,
        prizeText,
        prizeAmountCny,
        hasCashPrize: !isCreditOnly && (prizeAmountCny > 0 || /\bcash\b|\bprize\b|\$/i.test(title)),
        isFakeCash: isCreditOnly,
        hasResourceSupport: detectResourceSupport(title) || /credit|api/i.test(title),
        noCodeFriendly: detectNoCodeFriendly(title),
        participantsCount: typeof h.points === 'number' ? h.points : null,
        tags: inferTags(title, ['HN论坛', '极客野生', '海外', isCreditOnly ? '仅代金券/非现金' : ''].filter(Boolean)),
        summary: `Hacker News 极客论坛一手发布（${h.points || 0} 赞 · ${h.num_comments || 0} 讨论），极少国内曝光。`,
        coverUrl: '',
        sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: hnUrl }],
        isManual: false,
      });
    }
  }

  return items.slice(0, 10);
}
