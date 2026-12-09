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
  id: 'hackertrip',
  name: 'HackerTrip',
  url: 'https://hackertrip.space/',
  category: '国内野生黑客松聚合',
};

export async function scrapeHackerTrip() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];
  const seenUrls = new Set();

  $('a[href^="/hackathon/"]').each((_, el) => {
    const $a = $(el);
    const href = $a.attr('href');
    if (!href) return;
    const url = `https://hackertrip.space${href.split('?')[0]}`;
    if (seenUrls.has(url)) return;
    seenUrls.add(url);

    const title = cleanText($a.find('h3').first().text());
    if (!title || title.length < 3) return;

    const statusBadge = cleanText($a.find('span.rounded-full').first().text());
    if (statusBadge.includes('已结束')) return;

    const dateText = cleanText($a.find('svg.lucide-calendar').parent().text());
    const locationSpan = $a.find('svg.lucide-map-pin').parent();
    const locationText = cleanText(locationSpan.text());
    const modeTag = cleanText(locationSpan.next('span').text());

    const trophyBox = $a.find('svg.lucide-trophy').parent();
    const prizeFull = cleanText(trophyBox.attr('title') || trophyBox.text());
    const prizeShort = cleanText(trophyBox.text());
    const prizeText = prizeShort || prizeFull || '见赛事详情页';

    const usersText = cleanText($a.find('svg.lucide-users').parent().text());
    const usersNum = /^\d+$/.test(usersText) ? Number(usersText) : null;

    const coverUrl =
      $a.find('img.EventListCover-module___dlJHa__image').attr('src') ||
      $a.find('img').last().attr('src') ||
      '';

    const { startDate, deadline } = parseDateRange(dateText, '+08:00');
    const combinedLocation = modeTag ? `${modeTag} · ${locationText}` : locationText;
    const format = detectFormat(`${modeTag} ${locationText}`);
    const prizeAmountCny = estimatePrizeCny(`${prizeShort} ${prizeFull}`);
    const summary = prizeFull && prizeFull !== prizeShort ? prizeFull : `${statusBadge ? `[${statusBadge}] ` : ''}${locationText || '黑客松 / AI 创意开发赛事'}`;

    const fullText = `${title} ${summary} ${prizeFull} ${combinedLocation}`;

    items.push({
      id: stableId('ht', url),
      title,
      url,
      organizer: 'HackerTrip 收录主办方',
      region: /tokyo|san francisco|global|singapore|usa|europe/i.test(combinedLocation) ? 'overseas' : 'domestic',
      format,
      location: locationText.slice(0, 60) || modeTag || '线上',
      startDate,
      deadline,
      dateText: dateText || '见官网日程',
      prizeText: prizeText.slice(0, 110),
      prizeAmountCny,
      hasCashPrize:
        prizeAmountCny > 0 ||
        (/现金|奖金|奖池|元|\$|美元/.test(prizeFull) && !/待公布|未见统一现金|实物与权益/.test(prizeFull)),
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: usersNum,
      tags: inferTags(
        fullText,
        ['黑客松', modeTag, /仅限大学以下学生|高中生/.test(fullText) ? '资格受限' : ''].filter(Boolean),
      ),
      summary: summary.slice(0, 220),
      coverUrl,
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  return items;
}
