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
  id: 'waytoagi',
  name: 'WaytoAGI',
  url: 'https://www.waytoagi.com/zh/events',
  category: '国内野生 AI 社区',
};

export async function scrapeWaytoAGI() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const now = Date.now();
  const items = [];
  const seen = new Set();

  $('a[href*="/events/"], a[href*="/zh/events/"], a[href^="https://"]').each((_, el) => {
    const $a = $(el);
    const cardText = cleanText($a.text());
    if (!cardText || cardText.length < 10 || cardText.length > 400) return;

    const hasDate = /202\d-\d{2}-\d{2}/.test(cardText);
    const isCompetition = /大赛|挑战赛|黑客松|共创|征集|创作|hackathon|切磋/i.test(cardText);
    if (!hasDate && !isCompetition) return;

    const href = $a.attr('href') || '';
    if (!href || href === '/zh/events' || href === '/events') return;
    const url = href.startsWith('http') ? href : `https://www.waytoagi.com${href}`;
    if (seen.has(url)) return;
    seen.add(url);

    const { startDate, deadline } = parseDateRange(cardText, '+08:00');
    if (deadline && Date.parse(deadline) < now - 3 * 86400 * 1000) return;

    const titleCand =
      cleanText($a.find('h2, h3, .text-lg').first().text()) ||
      cleanText(cardText.replace(/202\d-\d{2}-\d{2}\s*[~-]\s*202\d-\d{2}-\d{2}/g, ''));
    if (!titleCand || titleCand.length < 4) return;
    if (!/大赛|挑战赛|黑客松|共创|征集|创作|hackathon|赛|营/i.test(titleCand)) return;

    const dateMatch = cardText.match(/202\d-\d{2}-\d{2}\s*[~-]\s*202\d-\d{2}-\d{2}/);
    const dateText = dateMatch ? dateMatch[0] : deadline ? `截止 ${deadline.slice(0, 10)}` : '近期活动';
    const coverUrl = $a.find('img').first().attr('src') || '';
    const format = detectFormat(cardText);
    const fullText = `${titleCand} ${cardText}`;

    items.push({
      id: stableId('wta', url),
      title: titleCand.slice(0, 90),
      url,
      organizer: 'WaytoAGI 社区联动',
      region: 'domestic',
      format,
      location: format === 'online' ? '线上' : '见详情页',
      startDate,
      deadline,
      dateText,
      prizeText: '社区/品牌奖池（见详情）',
      prizeAmountCny: 0,
      hasCashPrize: /现金|奖金|万元|奖池/.test(fullText),
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText) || true,
      participantsCount: null,
      tags: inferTags(fullText, ['WaytoAGI', '共创']),
      summary: cardText.slice(0, 200),
      coverUrl,
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  return items;
}
