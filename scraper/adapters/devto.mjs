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
  id: 'devto',
  name: 'DEV.to 挑战赛',
  url: 'https://dev.to/challenges',
  category: '海外开发者论坛官方挑战赛',
};

const ANNOUNCE_RE = /^(join|introducing|announcing|enter|participate|welcome to|launch)/i;
const SKIP_RE = /^(congrats|congratulations|an update|recap|roundup|what was your win|top \d)|challenge winners?!?\s*$/i;

export async function scrapeDevto() {
  const apiUrl = 'https://dev.to/api/articles?username=devteam&per_page=30';
  const res = await fetchWithTimeout(apiUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list)) return [];

  const now = Date.now();
  const items = [];

  for (const a of list) {
    const title = cleanText(a.title);
    const desc = cleanText(a.description);
    if (!title || SKIP_RE.test(title)) continue;
    if (!/challenge|hackathon|buildathon|competition/i.test(`${title} ${desc}`)) continue;
    if (!ANNOUNCE_RE.test(title) && !/prize|\$/i.test(title)) continue;

    // Official DEV Challenges normally stay open for ~21-35 days after publication
    const pubTs = Date.parse(a.published_at || '');
    if (!pubTs || now - pubTs > 42 * 86400 * 1000) continue;

    const estDeadlineIso = new Date(pubTs + 28 * 86400 * 1000).toISOString();
    const fullText = `${title} ${desc} ${(a.tag_list || []).join(' ')}`;
    const usdMatch = fullText.match(/\$[\d,]+(?:\.\d+)?[kK]?/);
    const prizeAmountCny = estimatePrizeCny(usdMatch ? usdMatch[0] : title);
    const prizeText = usdMatch
      ? `${usdMatch[0]}（${formatCnyApprox(prizeAmountCny)}）`
      : prizeAmountCny > 0
        ? formatCnyApprox(prizeAmountCny)
        : '官方现金奖金 + DEV 徽章（见帖子）';

    items.push({
      id: stableId('devto', `devto-${a.id}`),
      title,
      url: a.url,
      organizer: 'DEV Community Official',
      region: 'overseas',
      format: 'online',
      location: 'Global Online (DEV.to)',
      startDate: a.published_at || null,
      deadline: estDeadlineIso,
      dateText: `发布 ${String(a.published_at || '').slice(0, 10)}（预计约 4 周截稿）`,
      prizeText,
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /prize|\$/i.test(fullText),
      hasResourceSupport: detectResourceSupport(fullText) || true,
      noCodeFriendly: detectNoCodeFriendly(fullText) || /writing|prompt|beginner/i.test(fullText),
      participantsCount: typeof a.positive_reactions_count === 'number' ? a.positive_reactions_count : null,
      tags: inferTags(fullText, ['DEV.to论坛', '海外美元', ...(a.tag_list || []).slice(0, 2)]),
      summary: desc.slice(0, 220) || title,
      coverUrl: a.cover_image || a.social_image || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: a.url }],
      isManual: false,
    });
  }

  return items.slice(0, 10);
}
