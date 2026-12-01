import * as cheerio from 'cheerio';
import {
  cleanText,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  parseDateRange,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'tencent',
  name: '腾讯云竞赛',
  url: 'https://cloud.tencent.com/developer/competition',
  category: '国内大厂与开源平台',
};

export async function scrapeTencentComp() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];
  const seen = new Set();

  $('a.com-competition-panel').each((_, el) => {
    const $a = $(el);
    // Skip ended competitions
    if ($a.hasClass('com-competition-panel--end')) return;

    const href = $a.attr('href') || '';
    if (!href) return;
    const url = href.startsWith('http') ? href : `https://cloud.tencent.com${href}`;
    if (seen.has(url)) return;
    seen.add(url);

    const label = cleanText($a.find('.com-competition-panel__label').text());
    const title = cleanText($a.find('.com-competition-panel__tit').text());
    if (!title) return;

    const sub = cleanText($a.find('.com-competition-panel__sub-tit').text());
    const desc = cleanText($a.find('.com-competition-panel__desc').text());
    const fullText = `${title} ${label} ${sub} ${desc} ${cleanText($a.text())}`;
    const { startDate, deadline } = parseDateRange(fullText, '+08:00');
    const prizeAmountCny = estimatePrizeCny(fullText);

    items.push({
      id: stableId('tx', url),
      title,
      url,
      organizer: '腾讯云开发者社区',
      region: 'domestic',
      format: 'online',
      location: '线上（腾讯云）',
      startDate,
      deadline,
      dateText: deadline ? `截止 ${deadline.slice(0, 10)}` : '进行中（见腾讯云）',
      prizeText: prizeAmountCny > 0 ? `奖池约 ¥${prizeAmountCny.toLocaleString()}` : '奖金 / 算力券（见赛题页）',
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /奖金|现金|万元/.test(fullText),
      hasResourceSupport: detectResourceSupport(fullText) || true,
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, ['腾讯云', label || 'AI竞赛']),
      summary: (desc || sub || title).slice(0, 220),
      coverUrl: $a.find('img').first().attr('src') || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  return items;
}
