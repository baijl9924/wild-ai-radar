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
  id: 'huodongxing',
  name: '活动行',
  url: 'https://www.huodongxing.com/search?qs=%E9%BB%91%E5%AE%A2%E6%9D%BE',
  category: '国内野生线下/线上黑客松',
};

const QUERIES = ['黑客松', 'AI黑客松', 'AI应用大赛'];

export async function scrapeHuodongxing() {
  const now = Date.now();
  const seen = new Set();
  const items = [];

  for (const kw of QUERIES) {
    const searchUrl = `https://www.huodongxing.com/search?qs=${encodeURIComponent(kw)}`;
    const res = await fetchWithTimeout(searchUrl);
    if (!res.ok) continue;
    const html = await res.text();
    const $ = cheerio.load(html);

    $('.search-tab-content-item-mesh').each((_, el) => {
      const $card = $(el);
      const $link = $card.find('a[href*="/event/"]').first();
      const rawHref = $link.attr('href') || '';
      const evMatch = rawHref.match(/\/event\/(\d+)/);
      if (!evMatch) return;
      const evId = evMatch[1];
      if (seen.has(evId)) return;
      seen.add(evId);

      const url = `https://www.huodongxing.com/event/${evId}`;
      const title =
        cleanText($card.find('.item-title, .search-tab-content-item-title, h3, h4').first().text()) ||
        cleanText($card.find('img.item-logo').attr('title') || $card.find('img.item-logo').attr('alt') || '');
      if (!title || title.length < 4) return;

      // Keep actual competitions / hackathons / challenges / buildathons (skip retrospectives/summaries)
      if (!/黑客松|hackathon|大赛|挑战赛|竞赛|创作赛|buildathon|极限开发|共创赛|ai.*赛/i.test(title)) return;
      if (/总结大会|回顾|复盘|颁奖典礼|落幕/.test(title)) return;

      const cardText = cleanText($card.text());
      if (/已结束/.test(cardText)) return;

      // Filter out stale historical listings using cover logo YYYYMM path (e.g. /logo/202611/)
      const coverUrl = $card.find('img.item-logo').attr('src') || '';
      const ymMatch = coverUrl.match(/\/logo\/(20\d{2})(\d{2})\//);
      if (ymMatch) {
        const pubTs = Date.UTC(Number(ymMatch[1]), Number(ymMatch[2]) - 1, 1);
        if (now - pubTs > 150 * 86400 * 1000) return;
      }

      const { startDate, deadline } = parseDateRange(cardText, '+08:00');
      let resolvedDeadline = deadline;
      if (!resolvedDeadline) {
        const md = cardText.match(/(?:(202\d)[年\-\/.])?(\d{1,2})月(\d{1,2})日/);
        if (md) {
          const curYear = new Date().getFullYear();
          const curMonth = new Date().getMonth() + 1;
          const mo = Number(md[2]);
          const dy = Number(md[3]);
          let yr = md[1] ? Number(md[1]) : curYear;
          // Only roll into next year for Jan/Feb events when currently in Nov/Dec
          if (!md[1] && curMonth >= 11 && mo <= 3) yr = curYear + 1;
          const cand = Date.parse(`${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}T23:59:59+08:00`);
          if (!Number.isNaN(cand)) {
            resolvedDeadline = `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}T23:59:59+08:00`;
          }
        }
      }
      if (resolvedDeadline && Date.parse(resolvedDeadline) < now - 2 * 86400 * 1000) return;

      const prizeAmountCny = estimatePrizeCny(`${title} ${cardText}`);
      const prizePhrase = `${title} ${cardText}`.match(/(\d+(?:\.\d+)?\s*(?:万|W|w)?\s*(?:元|美元|美金)?\s*(?:总)?(?:奖金池|奖池|奖金))/);
      const prizeText = prizePhrase
        ? cleanText(prizePhrase[1])
        : prizeAmountCny > 0
          ? `约 ¥${prizeAmountCny >= 10000 ? `${Math.round((prizeAmountCny / 10000) * 10) / 10}万` : prizeAmountCny.toLocaleString()}`
          : '现场奖项 / 免费参与（见活动行）';

      const cityMatch = cardText.match(/(北京|上海|深圳|广州|杭州|成都|重庆|南京|苏州|武汉|西安|青岛|佛山|厦门|长沙|香港|线上)/);
      const location = cityMatch ? cityMatch[1] : '见活动行详情';
      const format = detectFormat(`${title} ${location} ${cardText}`);
      const fullText = `${title} ${cardText}`;

      items.push({
        id: stableId('hdx', `hdx-${evId}`),
        title,
        url,
        organizer: '活动行草根社区 / 主办方',
        region: 'domestic',
        format,
        location,
        startDate,
        deadline: resolvedDeadline,
        dateText: resolvedDeadline ? `活动/截止 ${resolvedDeadline.slice(0, 10)}` : '近期举行（见活动行）',
        prizeText,
        prizeAmountCny,
        hasCashPrize: prizeAmountCny > 0 || /奖金|奖池|现金/.test(fullText),
        hasResourceSupport: detectResourceSupport(fullText),
        noCodeFriendly: detectNoCodeFriendly(fullText),
        participantsCount: null,
        tags: inferTags(fullText, ['活动行', '野生黑客松']),
        summary: cardText.slice(0, 200) || title,
        coverUrl,
        sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
        isManual: false,
      });
    });
  }

  return items.slice(0, 16);
}
