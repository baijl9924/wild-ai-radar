import * as cheerio from 'cheerio';
import {
  cleanText,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'lablab',
  name: 'Lablab.ai',
  url: 'https://lablab.build/',
  category: '海外线上美元赛',
};

export async function scrapeLablab() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const now = Date.now();
  const items = [];
  const seen = new Set();

  $('time[datetime], time[dateTime]').each((_, el) => {
    const $time = $(el);
    const dt = $time.attr('datetime') || $time.attr('dateTime') || '';
    if (!dt) return;
    const ts = Date.parse(dt);
    if (!ts || ts < now - 5 * 86400 * 1000) return;

    // Walk up to find the enclosing link or card container
    const $card = $time.closest('a').length ? $time.closest('a') : $time.closest('article, [class*="rounded"], div').parent();
    const $link = $card.is('a') ? $card : $card.find('a[href]').first();
    const href = $link.attr('href') || '';
    if (!href || !/\/(event|ai-hackathons)\//i.test(href)) return;
    const url = href.startsWith('http') ? href : `https://lablab.build${href.startsWith('/') ? '' : '/'}${href}`;
    if (seen.has(url)) return;
    seen.add(url);

    const cardText = cleanText($card.text());
    const title =
      cleanText($card.find('h2, h3, h4').first().text()) ||
      cleanText($link.attr('aria-label') || '') ||
      cleanText($link.text()).slice(0, 80);
    if (!title || title.length < 4) return;

    const dateLabel = cleanText($time.text()) || dt.slice(0, 10);
    // Weekend hackathons on Lablab usually end ~2-4 days after start
    const deadlineIso = new Date(ts + 3 * 86400 * 1000).toISOString();
    const prizeAmountCny = estimatePrizeCny(cardText);
    const prizeMatch = cardText.match(/\$[\d,.]+[kK]?/);
    const prizeText = prizeMatch
      ? `${prizeMatch[0]}（约 ¥${Math.round(prizeAmountCny / 1000) / 10}万）`
      : 'API Credits + 生态奖金（见详情）';

    const participantsMatch = cardText.match(/(\d{2,5})\s*(?:participants|builders|joined)?/i);
    const coverUrl = $card.find('img').first().attr('src') || '';
    const fullText = `${title} ${cardText}`;

    items.push({
      id: stableId('ll', url),
      title,
      url,
      organizer: 'Lablab.ai Ecosystem',
      region: 'overseas',
      format: detectFormat(cardText),
      location: /online/i.test(cardText) ? 'Online' : 'Global Online',
      startDate: new Date(ts).toISOString(),
      deadline: deadlineIso,
      dateText: `${dt.slice(0, 10)} (${dateLabel})`,
      prizeText,
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0,
      hasResourceSupport: true,
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: participantsMatch ? Number(participantsMatch[1]) : null,
      tags: inferTags(fullText, ['海外美元', '48h黑客松', 'AI Agent']),
      summary: cardText.slice(0, 220),
      coverUrl: coverUrl.startsWith('/') ? `https://lablab.build${coverUrl}` : coverUrl,
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  return items;
}
