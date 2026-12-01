import * as cheerio from 'cheerio';
import {
  cleanText,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: '1zj',
  name: '全球征集网',
  url: 'https://www.1zj.com/',
  category: '国内市/县/文创与游戏小征集',
};

const CAT_URLS = [
  { url: 'https://www.1zj.com/index.php?m=content&c=index&a=lists&catid=112', label: '高校创意设计' },
  { url: 'https://www.1zj.com/index.php?m=content&c=index&a=lists&catid=107', label: '视觉/IP征集' },
];

const AI_FIT_RE = /游戏|AI|AIGC|数字|动漫|漫画|IP|海报|视觉|文创|创意|公益|动画|短视频|新锐|形象/i;
const SKIP_RE = /珠宝|首饰|服装|家具|木雕|包装|商用车/;

export async function scrape1zj() {
  const seen = new Set();
  const items = [];

  for (const cat of CAT_URLS) {
    const res = await fetchWithTimeout(cat.url);
    if (!res.ok) continue;
    const html = new TextDecoder('gbk').decode(Buffer.from(await res.arrayBuffer()));
    const $ = cheerio.load(html);

    $('a[href*="/2026/"], a[href*="/2027/"]').each((_, el) => {
      const $a = $(el);
      const rawHref = cleanText($a.attr('href') || '');
      if (!rawHref.endsWith('.html')) return;
      const url = rawHref.startsWith('http') ? rawHref : `https://www.1zj.com${rawHref.startsWith('/') ? '' : '/'}${rawHref}`;
      if (seen.has(url)) return;

      const title = cleanText($a.attr('title') || $a.text());
      if (!title || title.length < 6 || title.length > 65) return;
      if (!AI_FIT_RE.test(title) || SKIP_RE.test(title)) return;

      // Keep recently posted items (path has _MMDD e.g. _1201 or _1127)
      const pubMatch = url.match(/\/(202[6-7])\/[a-z]+_(\d{2})(\d{2})\//i);
      const pubDate = pubMatch ? `${pubMatch[1]}-${pubMatch[2]}-${pubMatch[3]}` : null;
      if (pubDate && Date.now() - Date.parse(pubDate) > 35 * 86400 * 1000) return;

      seen.add(url);
      const prizeAmountCny = estimatePrizeCny(title);

      items.push({
        id: stableId('1zj', url),
        title,
        url,
        organizer: '全球征集网 · 地方/高校征集',
        region: 'domestic',
        format: 'online',
        location: '线上投稿（可用 AI 辅助创作）',
        startDate: pubDate ? `${pubDate}T00:00:00+08:00` : null,
        deadline: null,
        dateText: pubDate ? `发布于 ${pubDate} · 征集中` : '近期征集（见详情页）',
        prizeText: prizeAmountCny > 0 ? `约 ¥${prizeAmountCny.toLocaleString()}` : '现金奖 / 荣誉证书（见征集公告）',
        prizeAmountCny,
        hasCashPrize: true,
        hasResourceSupport: false,
        noCodeFriendly: true,
        participantsCount: null,
        tags: inferTags(title, ['小比赛', '全球征集网', cat.label]),
        summary: `${title} — 极冷门地方/高校创意与游戏视觉征集，非常适合用 AI 辅助快速出稿捡漏。`,
        coverUrl: '',
        sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
        isManual: false,
      });
    });
  }

  return items.slice(0, 10);
}
