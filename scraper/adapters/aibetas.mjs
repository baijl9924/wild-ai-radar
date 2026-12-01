import * as cheerio from 'cheerio';
import {
  cleanText,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'aibetas',
  name: 'AIBetas 赛事日历',
  url: 'https://www.aibetas.com/competition-calendar',
  category: '国内 AIGC/AI 赛事垂直聚合站',
};

function parseMmDdToIso(mmdd = '', daysLeftText = '') {
  const now = new Date();
  const dLeft = daysLeftText.match(/(\d+)\s*天后截止/);
  if (dLeft) {
    const dt = new Date(Date.now() + Number(dLeft[1]) * 86400 * 1000);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}T23:59:59+08:00`;
  }
  if (/今天截止/.test(daysLeftText)) {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T23:59:59+08:00`;
  }
  const m = cleanText(mmdd).match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!m) return null;
  const mo = Number(m[1]);
  const dy = Number(m[2]);
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const yr = curMonth >= 11 && mo <= 4 ? curYear + 1 : curYear;
  return `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}T23:59:59+08:00`;
}

export async function scrapeAiBetas() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const now = Date.now();
  const seen = new Set();
  const items = [];

  // 1. Structured agenda items on the competition calendar
  $('article.competition-calendar-agenda-item').each((_, el) => {
    const $art = $(el);
    const $link = $art.find('a.competition-calendar-agenda-link, a[href*="/aigc_events/"]').first();
    const url = cleanText($link.attr('href') || '');
    if (!url || seen.has(url)) return;
    seen.add(url);

    const rawTitle = cleanText($art.find('h3').first().text());
    if (!rawTitle) return;

    const mmdd = cleanText($art.find('.competition-calendar-agenda-date strong').text());
    const typeLabel = cleanText($art.find('.competition-calendar-agenda-type').text());
    const urgencyText = cleanText($art.find('.competition-calendar-agenda-copy b').text());
    if (/已截止|已结束/.test(urgencyText)) return;

    const deadlineIso = parseMmDdToIso(mmdd, urgencyText);
    if (deadlineIso && Date.parse(deadlineIso) < now - 86400 * 1000) return;

    // Split title & inline subtitle separated by ｜ or |
    const [mainTitle, inlineMeta] = rawTitle.split(/[｜|]/).map(cleanText);
    const prizeAmountCny = estimatePrizeCny(rawTitle);
    const prizeMatch = rawTitle.match(/((?:总奖池|总奖金|奖金池|最高奖金|最高|奖金)[^，,。｜|]{2,18})/);
    const prizeText = prizeMatch
      ? cleanText(prizeMatch[1])
      : prizeAmountCny > 0
        ? `约 ¥${prizeAmountCny >= 10000 ? `${Math.round((prizeAmountCny / 10000) * 10) / 10}万` : prizeAmountCny.toLocaleString()}`
        : '见 AIBetas 详情页';

    const fullText = `${rawTitle} ${typeLabel}`;

    items.push({
      id: stableId('ab', url),
      title: mainTitle || rawTitle,
      url,
      organizer: 'AIBetas 赛事日历收录',
      region: 'domestic',
      format: 'online',
      location: '线上（AIBetas 收录）',
      startDate: null,
      deadline: deadlineIso,
      dateText: [deadlineIso ? `截止 ${deadlineIso.slice(0, 10)}` : mmdd, urgencyText].filter(Boolean).join(' · '),
      prizeText,
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /奖金|奖池|元|万/.test(rawTitle),
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText) || /AI视频|AI绘画|AI音乐|漫剧|短剧|创作/.test(fullText),
      participantsCount: null,
      tags: inferTags(fullText, ['AIBetas', typeLabel || 'AI赛事'].filter(Boolean)),
      summary: inlineMeta ? `${typeLabel ? `[${typeLabel}] ` : ''}${inlineMeta}` : rawTitle,
      coverUrl: '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  // 2. Also grab any active links from calendar day cells not yet in agenda list
  $('[data-date] a[href*="/aigc_events/"]').each((_, el) => {
    const $a = $(el);
    const url = cleanText($a.attr('href') || '');
    if (!url || seen.has(url)) return;
    const dateAttr = cleanText($a.closest('[data-date]').attr('data-date') || '');
    if (!dateAttr) return;
    const deadlineIso = `${dateAttr}T23:59:59+08:00`;
    if (Date.parse(deadlineIso) < now - 86400 * 1000) return;

    const rawTitle = cleanText($a.attr('title') || $a.text());
    if (!rawTitle || rawTitle.length < 4) return;
    seen.add(url);

    const [mainTitle, inlineMeta] = rawTitle.split(/[｜|]/).map(cleanText);
    const prizeAmountCny = estimatePrizeCny(rawTitle);

    items.push({
      id: stableId('ab', url),
      title: mainTitle || rawTitle,
      url,
      organizer: 'AIBetas 赛事日历收录',
      region: 'domestic',
      format: 'online',
      location: '线上（AIBetas 收录）',
      startDate: null,
      deadline: deadlineIso,
      dateText: `截止 ${dateAttr}`,
      prizeText: prizeAmountCny > 0
        ? `约 ¥${prizeAmountCny >= 10000 ? `${Math.round((prizeAmountCny / 10000) * 10) / 10}万` : prizeAmountCny.toLocaleString()}`
        : '奖金与规则见详情页',
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /奖金|奖池|元|万/.test(rawTitle),
      hasResourceSupport: detectResourceSupport(rawTitle),
      noCodeFriendly: detectNoCodeFriendly(rawTitle) || /视频|绘画|音乐|漫剧|短剧|创作/.test(rawTitle),
      participantsCount: null,
      tags: inferTags(rawTitle, ['AIBetas']),
      summary: inlineMeta || rawTitle,
      coverUrl: '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  // 3. Also scan /aigc_events listing to capture next-month / newly launched headline contests (e.g. Jan 2027)
  try {
    const listRes = await fetchWithTimeout('https://www.aibetas.com/aigc_events');
    if (listRes.ok) {
      const listHtml = await listRes.text();
      const $l = cheerio.load(listHtml);
      $l('a[href*="/aigc_events/"]').each((_, el) => {
        const $a = $l(el);
        const url = cleanText($a.attr('href') || '');
        if (!url || seen.has(url) || /\/aigc_events\/?$/.test(url)) return;
        const rawTitle = cleanText($a.attr('title') || $a.text());
        if (!rawTitle || rawTitle.length < 8 || /查看详情|了解更多|更多赛事/.test(rawTitle)) return;
        seen.add(url);

        const [mainTitle, inlineMeta] = rawTitle.split(/[｜|]/).map(cleanText);
        const prizeAmountCny = estimatePrizeCny(rawTitle);
        const prizeMatch = rawTitle.match(/((?:一等奖|总奖池|总奖金|奖金池|最高奖金|最高|奖金)[^，,。！!｜|]{2,18})/);

        items.push({
          id: stableId('ab', url),
          title: mainTitle || rawTitle,
          url,
          organizer: 'AIBetas 赛事精选',
          region: 'domestic',
          format: 'online',
          location: '线上（AIBetas 精选）',
          startDate: null,
          deadline: null,
          dateText: '火热征集中（含跨月/2027赛程）',
          prizeText: prizeMatch
            ? cleanText(prizeMatch[1])
            : prizeAmountCny > 0
              ? `约 ¥${prizeAmountCny >= 10000 ? `${Math.round((prizeAmountCny / 10000) * 10) / 10}万` : prizeAmountCny.toLocaleString()}`
              : '见 AIBetas 详情页',
          prizeAmountCny,
          hasCashPrize: prizeAmountCny > 0 || /奖金|奖池|万|元/.test(rawTitle),
          hasResourceSupport: detectResourceSupport(rawTitle),
          noCodeFriendly: detectNoCodeFriendly(rawTitle) || /短剧|视频|绘画|创作/.test(rawTitle),
          participantsCount: null,
          tags: inferTags(rawTitle, ['AIBetas', '跨月新赛']),
          summary: inlineMeta || rawTitle,
          coverUrl: '',
          sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
          isManual: false,
        });
      });
    }
  } catch {}

  return items;
}
