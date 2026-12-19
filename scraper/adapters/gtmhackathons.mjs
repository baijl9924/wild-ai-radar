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
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'gtmhackathons',
  name: 'GTM Hackathons',
  url: 'https://gtmhackathons.com/',
  category: '海外 AI Agent 真现金核验目录',
};

const RESTRICTED_RE =
  /(aws partner|north america only|us only|residents? of the united states only|employees? only|specific countries)/i;

export async function scrapeGtmHackathons() {
  const res = await fetchWithTimeout('https://gtmhackathons.com/api/events', {}, 12000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const list = Array.isArray(json?.events) ? json.events : [];

  const now = Date.now();
  const items = [];

  for (const e of list) {
    if (e.status && /closed|ended|expired|rejected|archived|draft/i.test(String(e.status))) continue;
    const title = cleanText(e.name || e.title);
    const rawUrl = cleanText(e.url || e.apply_url || '');
    if (!title || !rawUrl) continue;
    const url = normalizeUrl(rawUrl);

    const deadline = e.deadline || e.end_date || null;
    if (deadline && Date.parse(deadline) < now - 86400 * 1000) continue;

    const prizeType = String(e.prize_type || '').toLowerCase();
    const isNonCash = prizeType !== '' && prizeType !== 'cash' && prizeType !== 'mixed';
    const rawPrizeText = cleanText(e.prize_text || '');
    const prizeUsd = typeof e.prize_usd === 'number' && e.prize_usd > 0 ? e.prize_usd : 0;
    const prizeAmountCny = isNonCash
      ? 0
      : Math.max(prizeUsd > 0 ? Math.round(prizeUsd * 7.2) : 0, estimatePrizeCny(rawPrizeText));

    const prizeText = isNonCash
      ? `[非现金] ${rawPrizeText || '非现金/工具奖品'}`
      : rawPrizeText
        ? prizeAmountCny > 0 && !/¥|￥|元/.test(rawPrizeText)
          ? `${rawPrizeText}（${formatCnyApprox(prizeAmountCny)}）`
          : rawPrizeText
        : prizeAmountCny > 0
          ? formatCnyApprox(prizeAmountCny)
          : '奖金见官网';

    const format = e.format === 'in-person'
      ? 'offline'
      : e.format === 'hybrid'
        ? 'hybrid'
        : e.format === 'online'
          ? 'online'
          : detectFormat(`${e.format || ''} ${e.location || ''}`);

    const eligibility = cleanText(e.eligibility || '');
    const stackNotes = cleanText(e.stack_notes || '');
    const desc = cleanText(e.description || '');
    const summaryParts = [
      desc,
      stackNotes ? `技术栈：${stackNotes}` : '',
      eligibility ? `资格：${eligibility}` : '',
    ].filter(Boolean);
    const summary = summaryParts.join(' · ');

    const rawTags = Array.isArray(e.tags) ? e.tags.map((t) => cleanText(t)).filter(Boolean) : [];
    const fullText = `${title} ${summary} ${rawPrizeText} ${rawTags.join(' ')}`;
    const isRestricted = RESTRICTED_RE.test(`${title} ${eligibility} ${stackNotes}`);

    const extraTags = [
      'GTM核验',
      '海外美元',
      ...rawTags.slice(0, 3),
      isNonCash ? '仅代金券/非现金' : '',
      isRestricted ? '资格受限' : '',
    ].filter(Boolean);

    items.push({
      id: stableId('gtm', e.slug || url),
      title,
      url,
      organizer: cleanText(e.organizer) || 'GTM Hackathons',
      region: 'overseas',
      format,
      location: cleanText(e.location) || (format === 'online' ? 'Global Online' : '见官网'),
      startDate: e.start_date || null,
      deadline,
      dateText: deadline ? `截止 ${String(deadline).slice(0, 10)} UTC` : '进行中',
      prizeText,
      prizeAmountCny,
      hasCashPrize: !isNonCash && prizeAmountCny > 0,
      isFakeCash: isNonCash,
      hasResourceSupport: detectResourceSupport(fullText) || /credits|api/i.test(rawPrizeText),
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, extraTags),
      summary: summary.slice(0, 220) || title,
      coverUrl: cleanText(e.logo_url || ''),
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: e.slug ? `https://gtmhackathons.com/events/${e.slug}` : SOURCE_META.url }],
      isManual: false,
      nicheBoost: !isNonCash && !isRestricted && format === 'online' ? 10 : 0,
    });
  }

  return items;
}
