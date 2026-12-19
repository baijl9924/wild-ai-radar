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
  normalizeUrl,
  parseDateRange,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'agentdeadlines',
  name: 'AgentDeadlines',
  url: 'https://agentdeadlines.com/',
  category: '海外 AI Agent / 顶级基准与黑客松雷达',
};

const RESTRICTED_RE =
  /(north american? participants|open to north american|residents? of the united states only|us only|brazil only|singapore only|europe only|local universities)/i;

const NON_CASH_RE =
  /(mac studio|ps5|gta vi|api credits only|non[- ]cash|tbd|varies per event)/i;

function parsePageEvents(html) {
  const $ = cheerio.load(html);

  // 1. Parse JSON-LD structured Event list
  const ldByUrl = new Map();
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).text() || '{}');
      const list = Array.isArray(parsed?.itemListElement) ? parsed.itemListElement : [];
      for (const entry of list) {
        const ev = entry?.item || entry;
        if (ev?.url && ev?.name) {
          ldByUrl.set(normalizeUrl(ev.url), ev);
        }
      }
    } catch {
      // ignore malformed JSON-LD blocks
    }
  });

  // 2. Parse rendered event cards to extract exact prize text, countdown deadline & hashtags
  const results = [];
  const seen = new Set();

  $('a[href^="http"]').each((_, el) => {
    const linkText = cleanText($(el).text());
    if (!/^Apply\b/i.test(linkText)) return;

    const rawHref = cleanText($(el).attr('href') || '');
    if (!rawHref) return;
    const href = rawHref.replace(/^https?:\/\/lablab\.ai\/ai-hackathons\//i, 'https://starfieldlabs.ai/ai-hackathons/');
    const norm = normalizeUrl(href);
    if (seen.has(norm)) return;
    seen.add(norm);

    const $card = $(el).closest('div[class*="rounded"], article, li');
    const cardText = cleanText($card.text());
    const ld = ldByUrl.get(norm) || {};

    const title = cleanText(ld.name || $card.find('h2, h3, h4').first().text());
    if (!title || title.length < 3) return;
    // Skip generic rolling placeholder cards
    if (/rolling listing|varies per event/i.test(`${title} ${cardText}`)) return;

    // Extract metadata line like "Dec 27, 2026 · Online · $21,000"
    const metaMatch = cardText.match(
      /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},\s*202\d)\s*·\s*(Online|In-person|Hybrid)(?:\s*·\s*([^#]+?))?(?=\s*(?:hackathon|competition|benchmark|#|$))/i,
    );
    const cardDateStr = metaMatch?.[1] || '';
    const cardFormatStr = metaMatch?.[2] || '';
    const cardPrizeRaw = cleanText(metaMatch?.[3] || '');

    // Deadline: prefer card's primary countdown deadline (captures registration cutoffs), fallback to JSON-LD endDate
    const parsedCardDate = cardDateStr ? parseDateRange(cardDateStr, 'Z') : { deadline: null };
    const ldEnd = ld.endDate ? (String(ld.endDate).includes('T') ? ld.endDate : `${ld.endDate}T23:59:59Z`) : null;
    const ldStart = ld.startDate ? (String(ld.startDate).includes('T') ? ld.startDate : `${ld.startDate}T00:00:00Z`) : null;
    const deadline = parsedCardDate.deadline || ldEnd;

    // Attendance format
    const attendance = String(ld.eventAttendanceMode || '');
    const format = /Offline/i.test(attendance) || /in-person/i.test(cardFormatStr)
      ? 'offline'
      : /Mixed/i.test(attendance) || /hybrid/i.test(cardFormatStr)
        ? 'hybrid'
        : detectFormat(`${cardFormatStr} ${ld.description || ''}`);

    // Prize estimation & cash check
    const description = cleanText(ld.description || cardText.replace(/^D-\s*\d+\s*/i, '').replace(/Apply\s*→?$/i, ''));
    const prizeSource = cardPrizeRaw || description;
    const isNonCash =
      (!cardPrizeRaw || /^tbd$/i.test(cardPrizeRaw) || NON_CASH_RE.test(cardPrizeRaw)) &&
      !/\$[\d,]+|€[\d,]+|¥[\d,]+|AED\s*[\d.]+|S\$[\d,]+/i.test(cardPrizeRaw);

    let prizeAmountCny = isNonCash ? 0 : estimatePrizeCny(prizeSource);
    // Fix JPY (e.g., Tokyo ¥1,000,000) vs CNY
    if (!isNonCash && /¥/.test(cardPrizeRaw) && /tokyo|japan|jpy/i.test(`${title} ${description}`)) {
      const jpy = cardPrizeRaw.match(/¥\s*([\d,]+)/);
      if (jpy) prizeAmountCny = Math.round(Number(jpy[1].replace(/,/g, '')) * 0.048);
    }
    // Support AED / S$ / CAD estimates if estimatePrizeCny returned 0
    if (!isNonCash && prizeAmountCny === 0) {
      const aed = cardPrizeRaw.match(/AED\s*([\d.]+)\s*M/i);
      const sgd = cardPrizeRaw.match(/S\$\s*([\d,]+)/i);
      const cad = cardPrizeRaw.match(/CAD\s*([\d,]+)/i);
      if (aed) prizeAmountCny = Math.round(Number(aed[1]) * 1_000_000 * 1.96);
      else if (sgd) prizeAmountCny = Math.round(Number(sgd[1].replace(/,/g, '')) * 5.4);
      else if (cad) prizeAmountCny = Math.round(Number(cad[1].replace(/,/g, '')) * 5.2);
    }

    const prizeText = cardPrizeRaw && !/^tbd$/i.test(cardPrizeRaw)
      ? prizeAmountCny > 0 && (!/¥|￥|元/.test(cardPrizeRaw) || /tokyo|japan|jpy/i.test(`${title} ${description}`))
        ? `${cardPrizeRaw}（${formatCnyApprox(prizeAmountCny)}）`
        : isNonCash
          ? `[非现金] ${cardPrizeRaw}`
          : cardPrizeRaw
      : '奖金见官网';

    const hashtags = $card
      .find('span, a')
      .map((_, node) => cleanText($(node).text()))
      .get()
      .filter((t) => /^#[a-zA-Z0-9_-]{2,24}$/.test(t))
      .map((t) => t.slice(1))
      .slice(0, 4);
    const organizer = cleanText(ld.organizer?.name || 'AgentDeadlines');
    const fullText = `${title} ${description} ${organizer} ${cardPrizeRaw} ${hashtags.join(' ')}`;
    const isRestricted = RESTRICTED_RE.test(fullText);
    const isDomestic = /alipay|tsmc|中国|北京|上海|香港/i.test(`${title} ${organizer}`);

    const extraTags = [
      'AgentDeadlines',
      isDomestic ? '港澳台/华语' : '海外美元',
      ...hashtags,
      isNonCash && cardPrizeRaw && !/^tbd$/i.test(cardPrizeRaw) ? '仅代金券/非现金' : '',
      isRestricted ? '资格受限' : '',
    ].filter(Boolean);

    const locName = Array.isArray(ld.location)
      ? ld.location.map((l) => l.name).filter((x) => x && x !== 'TBA').join(' / ')
      : ld.location?.name || '';
    const location =
      format === 'online'
        ? 'Global Online'
        : locName || (format === 'hybrid' ? 'Global Online + 线下' : '线下（见官网）');

    const dateText = cardDateStr
      ? ldEnd && parsedCardDate.deadline && ldEnd.slice(0, 10) !== parsedCardDate.deadline.slice(0, 10)
        ? `节点 ${cardDateStr} · 总截止 ${ldEnd.slice(0, 10)}`
        : `截止 ${cardDateStr}`
      : ldEnd
        ? `截止 ${ldEnd.slice(0, 10)}`
        : '进行中';

    results.push({
      id: stableId('ad', norm),
      title,
      url: href,
      organizer,
      region: isDomestic ? 'domestic' : 'overseas',
      format,
      location,
      startDate: ldStart,
      deadline,
      dateText,
      prizeText,
      prizeAmountCny,
      hasCashPrize: !isNonCash && prizeAmountCny > 0,
      isFakeCash: isNonCash && Boolean(cardPrizeRaw) && !/^tbd$/i.test(cardPrizeRaw),
      hasResourceSupport: detectResourceSupport(fullText) || /credits|fellowship|grant/i.test(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, extraTags),
      summary: description.slice(0, 220) || title,
      coverUrl: '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: SOURCE_META.url }],
      isManual: false,
      nicheBoost: format === 'online' && !isNonCash && !isRestricted && prizeAmountCny >= 15000 ? 12 : 4,
    });
  });

  return results;
}

export async function scrapeAgentDeadlines() {
  const pages = ['https://agentdeadlines.com/', 'https://agentdeadlines.com/ai-competitions'];
  const htmlList = await Promise.all(
    pages.map(async (u) => {
      const res = await fetchWithTimeout(u, {}, 12000);
      if (!res.ok) throw new Error(`HTTP ${res.status} (${u})`);
      return res.text();
    }),
  );

  const now = Date.now();
  const seen = new Set();
  const items = [];

  for (const html of htmlList) {
    for (const ev of parsePageEvents(html)) {
      const key = normalizeUrl(ev.url);
      if (seen.has(key)) continue;
      seen.add(key);
      if (ev.deadline && Date.parse(ev.deadline) < now - 86400 * 1000) continue;
      items.push(ev);
    }
  }

  return items;
}
