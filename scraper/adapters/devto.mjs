import * as cheerio from 'cheerio';
import {
  cleanText,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  formatCnyApprox,
  inferTags,
  parseDateRange,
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

async function scrapeChallengeHub() {
  const res = await fetchWithTimeout(SOURCE_META.url, {}, 12000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const candidates = [];
  const seen = new Set();

  $('a[href*="/challenges/"]').each((_, el) => {
    const href = cleanText($(el).attr('href') || '');
    const cardText = cleanText($(el).text());
    if (!href || !cardText) return;
    // Only pick Live or Upcoming cards from Active Challenges / Launching Soon sections
    const isLive = /\bLive\b/i.test(cardText);
    const isUpcoming = /\bUpcoming\b/i.test(cardText);
    if (!isLive && !isUpcoming) return;

    const url = href.startsWith('http') ? href : `https://dev.to${href.startsWith('/') ? '' : '/'}${href}`;
    if (seen.has(url)) return;
    seen.add(url);

    const title = cleanText(
      cardText
        .replace(/\b(Live|Upcoming|Cash prizes)\b/gi, '')
        .replace(/[🤑→🏆]/g, '')
        .trim(),
    );
    candidates.push({ url, title, isLive, isUpcoming, hasCashHint: /cash prizes|\$/i.test(cardText) });
  });

  const now = Date.now();
  const detailed = await Promise.all(
    candidates.slice(0, 8).map(async (c) => {
      try {
        const r = await fetchWithTimeout(c.url, {}, 9000);
        if (!r.ok) return { ...c, pageText: '' };
        const detailHtml = await r.text();
        const $d = cheerio.load(detailHtml);
        const h1 = cleanText($d('h1').first().text()) || c.title;
        const bodyText = cleanText($d('main, #main-content, body').first().text());
        const ogImg = cleanText($d('meta[property="og:image"]').attr('content') || '');
        return { ...c, title: h1, pageText: bodyText, coverUrl: ogImg };
      } catch {
        return { ...c, pageText: '', coverUrl: '' };
      }
    }),
  );

  const items = [];
  for (const c of detailed) {
    const text = c.pageText || '';
    const dueMatch = text.match(/Submissions?\s+due:\s*([A-Z][a-z]+\s+\d{1,2},\s*202\d)/i);
    const startMatch = text.match(/Contest\s+start:\s*([A-Z][a-z]+\s+\d{1,2},\s*202\d)/i);
    const runMatch = text.match(/runs?\s+(?:from\s+)?([A-Z][a-z]+\s+\d{1,2}(?:,\s*202\d)?\s*(?:to|–|-)\s*[A-Z][a-z]+\s+\d{1,2}(?:,\s*202\d)?)/i);

    const { deadline: dueIso } = dueMatch ? parseDateRange(dueMatch[1], 'Z') : { deadline: null };
    const { startDate: startIso } = startMatch ? parseDateRange(startMatch[1], 'Z') : { startDate: null };
    const fallbackRange = !dueIso && runMatch ? parseDateRange(`${runMatch[1]}, ${new Date().getUTCFullYear()}`, 'Z') : { startDate: null, deadline: null };
    const deadline = dueIso || fallbackRange.deadline;
    const startDate = startIso || fallbackRange.startDate;

    if (deadline && Date.parse(deadline) < now - 86400 * 1000) continue;

    const prizeSnippet = text.match(/\$[\d,]+(?:\.\d+)?[kK]?\s*(?:in prizes|USD|total|prize pool|across [^.,]{3,40})?/i)?.[0] || '';
    const prizeAmountCny = estimatePrizeCny(prizeSnippet);
    const prizeText = prizeSnippet
      ? prizeAmountCny > 0
        ? `${cleanText(prizeSnippet)}（${formatCnyApprox(prizeAmountCny)}）`
        : cleanText(prizeSnippet)
      : c.hasCashHint
        ? '官方美元现金奖 + DEV 徽章（细则见官方页）'
        : '官方奖金 / DEV 徽章（见官方页）';

    const descMatch = text.match(/Challenge Prompt\s+(.{20,240})/i) || text.match(/(?:runs [^.]+?\.\s*)([^.]{20,220}\.)/i);
    const summary = cleanText(descMatch?.[1] || `${c.isUpcoming ? '[即将开启] ' : '[进行中] '}DEV.to 官方挑战赛 · ${c.title}`).slice(0, 220);

    const fullText = `${c.title} ${summary} ${prizeSnippet} ${text.slice(0, 1200)}`;
    const dateText = dueMatch
      ? `${startMatch ? `${startMatch[1]} ~ ` : '截止 '}${dueMatch[1]}`
      : runMatch
        ? runMatch[1]
        : c.isUpcoming
          ? '即将开启（DEV.to）'
          : '进行中（DEV.to）';

    items.push({
      id: stableId('devto', c.url),
      title: c.title,
      url: c.url,
      organizer: 'DEV Community Official',
      region: 'overseas',
      format: 'online',
      location: 'Global Online (DEV.to)',
      startDate,
      deadline,
      dateText,
      prizeText,
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || c.hasCashHint,
      hasResourceSupport: true,
      noCodeFriendly: detectNoCodeFriendly(fullText) || /writing|prompt|beginner/i.test(fullText),
      participantsCount: null,
      tags: inferTags(fullText, ['DEV.to论坛', '海外美元', '小比赛', c.isLive ? '刚开赛' : '即将开赛']),
      summary,
      coverUrl: c.coverUrl || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: c.url }],
      isManual: false,
      nicheBoost: 16,
    });
  }

  return items;
}

async function scrapeDevteamArticles() {
  const apiUrl = 'https://dev.to/api/articles?username=devteam&per_page=30';
  const res = await fetchWithTimeout(apiUrl, {}, 10000);
  if (!res.ok) return [];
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

    const pubTs = Date.parse(a.published_at || '');
    if (!pubTs || now - pubTs > 42 * 86400 * 1000) continue;

    const estDeadlineIso = new Date(pubTs + 28 * 86400 * 1000).toISOString();
    if (Date.parse(estDeadlineIso) < now - 86400 * 1000) continue;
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

  return items;
}

export async function scrapeDevto() {
  const [hubItems, articleItems] = await Promise.all([
    scrapeChallengeHub().catch(() => []),
    scrapeDevteamArticles().catch(() => []),
  ]);

  const seen = new Set(hubItems.map((x) => x.url));
  const merged = [...hubItems];
  for (const a of articleItems) {
    if (!seen.has(a.url)) {
      seen.add(a.url);
      merged.push(a);
    }
  }
  return merged.slice(0, 12);
}
