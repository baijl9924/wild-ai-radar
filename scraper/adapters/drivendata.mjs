import * as cheerio from 'cheerio';
import {
  cleanText,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  formatCnyApprox,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'drivendata',
  name: 'DrivenData',
  url: 'https://www.drivendata.org/competitions/',
  category: '海外 AI 向善 / 公益数据赛',
};

export async function scrapeDrivenData() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];
  const seen = new Set();

  $('.panel').each((_, el) => {
    const $p = $(el);
    const style = $p.attr('style') || '';
    // Keep active prize / open competitions, skip archived/practice-only benchmark cards unless live
    if (!style.includes('--color-prize')) return;

    const $link = $p.find('a[href^="/competitions/"]').first();
    const href = $link.attr('href') || '';
    if (!href) return;
    const url = `https://www.drivendata.org${href}`;
    if (seen.has(url)) return;
    seen.add(url);

    const panelText = cleanText($p.text());
    if (/completed|closed|ended/i.test(panelText) && !/active|open|prize/i.test(panelText)) return;

    const title =
      cleanText($link.attr('title') || '') ||
      cleanText($p.find('h3, h4, h5, .card-title').first().text());
    if (!title || title.length < 4) return;

    const usdMatch = panelText.match(/\$[\d,]+(?:\.\d+)?[kKmM]?/);
    const prizeAmountCny = estimatePrizeCny(usdMatch ? usdMatch[0] : panelText);
    const prizeText = usdMatch
      ? `${usdMatch[0]}（${formatCnyApprox(prizeAmountCny)}）`
      : '美元公益奖金池（见 DrivenData 详情）';

    const joinedMatch = panelText.match(/([\d,]+)\s*joined/i);
    const participantsCount = joinedMatch ? Number(joinedMatch[1].replace(/,/g, '')) : null;
    const hashTags = [...panelText.matchAll(/#([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
    const bgMatch = ($link.attr('style') || '').match(/url\(([^)]+)\)/);
    const coverUrl = bgMatch ? bgMatch[1].replace(/['"\s]/g, '') : '';

    const fullText = `${title} ${panelText} social good AI`;

    items.push({
      id: stableId('dd', url),
      title,
      url,
      organizer: 'DrivenData (AI for Social Good)',
      region: 'overseas',
      format: 'online',
      location: 'Global Online',
      startDate: null,
      deadline: null,
      dateText: '进行中（DrivenData 公益奖金赛）',
      prizeText,
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /prize|\$/i.test(panelText),
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: false,
      participantsCount,
      tags: inferTags(fullText, ['AI向善', 'DrivenData', '海外美元', ...hashTags.slice(0, 2)]),
      summary: panelText.slice(0, 220),
      coverUrl,
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  return items.slice(0, 10);
}
