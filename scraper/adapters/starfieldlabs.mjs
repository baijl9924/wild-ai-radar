import * as cheerio from 'cheerio';
import {
  cleanText,
  detectFormat,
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
  id: 'starfieldlabs',
  name: 'Starfield Labs',
  url: 'https://starfieldlabs.ai/',
  category: '海外线上美元赛（原 Lablab.ai）',
};

export async function scrapeStarfieldLabs() {
  const res = await fetchWithTimeout(SOURCE_META.url, {}, 12000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const now = Date.now();
  const items = [];
  const seen = new Set();

  $('div[data-slot="body"]').each((_, el) => {
    const $body = $(el);
    const $link = $body.find('h3[data-slot="title"] a[href], h2 a[href]').first();
    const href = cleanText($link.attr('href') || '');
    const title = cleanText($link.text());
    if (!title || !href || !/\/ai-hackathons\//i.test(href)) return;

    const url = href.startsWith('http')
      ? href
      : `https://starfieldlabs.ai${href.startsWith('/') ? '' : '/'}${href}`;
    if (seen.has(url)) return;
    seen.add(url);

    const $card = $body.parent();
    const fullCardText = cleanText($card.text());
    if (/\bEnded\b/i.test(fullCardText)) return;

    const metaDesc = cleanText($body.find('p[data-slot="meta"]').text());
    const dateChip = cleanText($body.find('span[data-slot="chip"]').first().text());
    const prizeVal = cleanText($body.find('div[data-slot="foot"] .text-prize').text()).replace(/✦/g, '').trim();
    const coverUrl = cleanText($card.find('img').first().attr('src') || '');

    // Fill missing year for short ranges like "Dec 14 – 21"
    const dateWithYear = /202\d/.test(dateChip) ? dateChip : `${dateChip}, ${new Date().getUTCFullYear()}`;
    const { startDate, deadline } = parseDateRange(dateWithYear, 'Z');
    if (deadline && Date.parse(deadline) < now - 86400 * 1000) return;

    const isCashPrize = /\$[\d,]+|€[\d,]+|USDC|USD/i.test(prizeVal);
    const prizeAmountCny = isCashPrize ? estimatePrizeCny(prizeVal) : 0;
    const prizeText = prizeVal
      ? isCashPrize && prizeAmountCny > 0
        ? `${prizeVal}（${formatCnyApprox(prizeAmountCny)}）`
        : `[非现金] ${prizeVal}`
      : '平台奖项与生态扶持（见 Starfield Labs）';

    const fullText = `${title} ${metaDesc} ${prizeVal} ${dateChip}`;

    items.push({
      id: stableId('sf', url),
      title,
      url,
      organizer: 'Starfield Labs（原 Lablab.ai）',
      region: 'overseas',
      format: detectFormat(`${fullCardText} Online`),
      location: 'Global Online (Starfield Labs)',
      startDate,
      deadline,
      dateText: dateChip || (deadline ? `截止 ${deadline.slice(0, 10)}` : 'Upcoming'),
      prizeText,
      prizeAmountCny,
      hasCashPrize: isCashPrize && prizeAmountCny > 0,
      isFakeCash: Boolean(prizeVal) && !isCashPrize,
      hasResourceSupport: detectResourceSupport(fullText) || true,
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, ['Starfield Labs', '海外美元', '黑客松', !isCashPrize && prizeVal ? '仅代金券/非现金' : ''].filter(Boolean)),
      summary: metaDesc.slice(0, 220) || title,
      coverUrl,
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
      nicheBoost: isCashPrize ? 14 : 6,
    });
  });

  return items;
}
