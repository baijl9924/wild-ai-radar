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
  id: 'qbitai',
  name: '量子位快讯',
  url: 'https://www.qbitai.com/',
  category: '国内 AI 媒体首发赛事雷达',
};

const CONTEST_RE = /(黑客松|hackathon|大赛|挑战赛|竞赛|创作赛|征集令|赏金赛)/i;
const ACTION_RE = /(报名|开启|启动|征集|奖池|奖金|万元|美金|美元|火热|赛道|截稿)/;
const SKIP_RE = /(落幕|收官|获奖名单|夺冠|拿了|冠军揭晓|盘点|回顾)/;

export async function scrapeQbitai() {
  const res = await fetchWithTimeout('https://www.qbitai.com/feed');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const $ = cheerio.load(xml, { xmlMode: true });

  const now = Date.now();
  const items = [];

  $('item').each((_, el) => {
    const $it = $(el);
    const title = cleanText($it.find('title').first().text());
    const url = cleanText($it.find('link').first().text());
    const desc = cleanText($it.find('description').first().text().replace(/<[^>]+>/g, ' '));
    const pubDateStr = cleanText($it.find('pubDate').first().text());
    if (!title || !url || SKIP_RE.test(title)) return;
    if (!CONTEST_RE.test(title) || !ACTION_RE.test(`${title} ${desc}`)) return;

    const pubTs = Date.parse(pubDateStr);
    if (pubTs && now - pubTs > 45 * 86400 * 1000) return;

    const combined = `${title} ${desc}`;
    const { startDate, deadline } = parseDateRange(combined, '+08:00');
    if (deadline && Date.parse(deadline) < now - 2 * 86400 * 1000) return;

    const prizeAmountCny = estimatePrizeCny(combined);

    items.push({
      id: stableId('qb', url),
      title,
      url,
      organizer: '量子位快讯首发',
      region: 'domestic',
      format: detectFormat(combined),
      location: detectFormat(combined) === 'online' ? '线上（见量子位报道）' : '见详情',
      startDate: startDate || (pubTs ? new Date(pubTs).toISOString() : null),
      deadline,
      dateText: deadline ? `截止 ${deadline.slice(0, 10)}` : `快讯 ${pubTs ? new Date(pubTs).toISOString().slice(0, 10) : '近期'}`,
      prizeText: prizeAmountCny > 0
        ? `约 ¥${prizeAmountCny >= 10000 ? `${Math.round((prizeAmountCny / 10000) * 10) / 10}万` : prizeAmountCny.toLocaleString()}`
        : '奖金 / 算力见原文报道',
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /奖金|奖池|现金/.test(combined),
      hasResourceSupport: detectResourceSupport(combined),
      noCodeFriendly: detectNoCodeFriendly(combined),
      participantsCount: null,
      tags: inferTags(combined, ['量子位首发', 'AI赛事']),
      summary: desc.slice(0, 220) || title,
      coverUrl: '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  return items.slice(0, 8);
}
