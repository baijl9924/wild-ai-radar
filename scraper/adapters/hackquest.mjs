import * as cheerio from 'cheerio';
import {
  cleanText,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  parseDateRange,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'hackquest',
  name: 'HackQuest',
  url: 'https://www.hackquest.io/hackathons',
  category: '海外 / 亚太线上 Buildathon',
};

export async function scrapeHackQuest() {
  const res = await fetchWithTimeout(SOURCE_META.url, {
    headers: { 'Accept-Language': 'en-US,en;q=0.9' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];
  const seen = new Set();

  $('a[href*="/hackathons/"]').each((_, el) => {
    const $a = $(el);
    const href = $a.attr('href') || '';
    if (!href || /\/hackathons\/?$/.test(href)) return;
    const cleanHref = href.startsWith('http') ? href.split('?')[0] : `https://www.hackquest.io${href.split('?')[0]}`;
    const url = cleanHref;
    if (seen.has(url)) return;
    seen.add(url);

    const cardText = cleanText($a.text());
    if (/ended|past|closed|已结束|winner announced/i.test(cardText.slice(0, 80))) return;

    const title = cleanText($a.find('h2, h3').first().text());
    if (!title || title.length < 4) return;

    const statusBadge = cleanText($a.find('span.rounded-full').first().text());
    const timeLeft = cleanText($a.find('span.rounded-full').eq(1).text());
    const sub = cleanText($a.find('p').first().text());

    // Extract relative deadline from "X days left" / "a month left" / "3 months left"
    let deadlineIso = null;
    const dMatch = timeLeft.match(/(\d+|a|an)\s*day/i);
    const mMatch = timeLeft.match(/(\d+|a|an)\s*month/i);
    if (dMatch) {
      const n = /^\d+$/.test(dMatch[1]) ? Number(dMatch[1]) : 1;
      deadlineIso = new Date(Date.now() + n * 86400 * 1000).toISOString();
    } else if (mMatch) {
      const n = /^\d+$/.test(mMatch[1]) ? Number(mMatch[1]) : 1;
      deadlineIso = new Date(Date.now() + n * 30 * 86400 * 1000).toISOString();
    } else {
      deadlineIso = parseDateRange(cardText, 'Z').deadline;
    }

    const prizeMatch = cardText.match(/\$[\d,]+(?:\.\d+)?[kKmM]?|\d[\d,]*\s*USD[CT]?/i);
    const prizeAmountCny = estimatePrizeCny(prizeMatch?.[0] || cardText);
    const prizeText = prizeMatch
      ? `${prizeMatch[0]}（约 ¥${prizeAmountCny >= 10000 ? `${Math.round((prizeAmountCny / 10000) * 10) / 10}万` : prizeAmountCny.toLocaleString()}）`
      : '美元奖金池（见 HackQuest 详情）';

    const format = detectFormat(`${title} ${cardText}`);
    const fullText = `${title} ${sub} ${cardText}`;

    items.push({
      id: stableId('hq', url),
      title,
      url,
      organizer: 'HackQuest Ecosystem',
      region: 'overseas',
      format,
      location: format === 'online' ? 'Online' : 'APAC / Global',
      startDate: null,
      deadline: deadlineIso,
      dateText: [statusBadge, timeLeft].filter(Boolean).join(' · ') || 'Registration Open',
      prizeText,
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /prize|usd|\$/i.test(cardText),
      hasResourceSupport: detectResourceSupport(fullText) || true,
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, ['HackQuest', '海外美元', 'Buildathon']),
      summary: (sub || cardText).slice(0, 220),
      coverUrl: $a.find('img').first().attr('src') || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  return items.slice(0, 14);
}
