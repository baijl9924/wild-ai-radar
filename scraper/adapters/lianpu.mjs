import * as cheerio from 'cheerio';
import {
  cleanText,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  fetchWithTimeout,
  inferTags,
  parseDateRange,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'lianpu',
  name: '联谱 Lianpu',
  url: 'https://www.lianpu.com/',
  category: '国内野生黑客松聚合',
};

const COMPETITION_RE = /黑客松|hackathon|大赛|挑战赛|竞赛|创作赛|创新赛|赏金|总决赛|opc.*赛|冲刺营|共创季/i;

export async function scrapeLianpu() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  // Extract from JSON-LD ItemList
  const ldItems = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      if (data?.['@type'] === 'ItemList' && Array.isArray(data.itemListElement)) {
        for (const entry of data.itemListElement) {
          if (entry?.name && entry?.url) {
            ldItems.push({ title: cleanText(entry.name), url: cleanText(entry.url) });
          }
        }
      }
    } catch {}
  });

  // Also index card text snippets keyed by /event/ path
  const cardHints = new Map();
  $('a[href*="/event/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const slug = href.split('/event/')[1]?.split('?')[0];
    if (!slug) return;
    const text = cleanText($(el).text());
    if (text.length > (cardHints.get(slug)?.length || 0)) {
      cardHints.set(slug, text);
    }
  });

  const items = [];
  const seen = new Set();

  for (const raw of ldItems) {
    if (!COMPETITION_RE.test(raw.title)) continue;
    if (seen.has(raw.url)) continue;
    seen.add(raw.url);

    const slug = raw.url.split('/event/')[1]?.split('?')[0] || '';
    const hint = cardHints.get(slug) || '';
    const { startDate, deadline } = parseDateRange(hint, '+08:00');
    const format = detectFormat(`${raw.title} ${hint}`);
    const cityMatch = hint.match(/(北京|上海|深圳|广州|杭州|佛山|重庆|成都|青岛|南京|苏州|武汉|西安|香港|线上)/);
    const location = cityMatch ? cityMatch[1] : format === 'online' ? '线上' : '见详情页';
    const fullText = `${raw.title} ${hint}`;

    items.push({
      id: stableId('lp', raw.url),
      title: raw.title,
      url: raw.url,
      organizer: '联谱 Lianpu 收录',
      region: 'domestic',
      format,
      location,
      startDate,
      deadline,
      dateText: deadline ? `截止/活动 ${deadline.slice(0, 10)}` : '近期举行（见联谱详情）',
      prizeText: '奖金 / 孵化权益见活动页',
      prizeAmountCny: 0,
      hasCashPrize: /奖金|万元|现金/.test(fullText),
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, ['联谱精选', '黑客松/赛']),
      summary: (hint || raw.title).slice(0, 200),
      coverUrl: '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: raw.url }],
      isManual: false,
    });
  }

  return items;
}
