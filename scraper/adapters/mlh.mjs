import {
  cleanText,
  detectNoCodeFriendly,
  fetchWithTimeout,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'mlh',
  name: 'MLH 2027',
  url: 'https://mlh.io/seasons/2027/events',
  category: '海外全球高校黑客松',
};

function extractBalancedArray(src, key) {
  const keyPos = src.indexOf(key);
  if (keyPos === -1) return null;
  const start = src.indexOf('[', keyPos);
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) return src.slice(start, i + 1);
      }
    }
  }
  return null;
}

export async function scrapeMlh() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();

  const decoded = html
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

  const rawArr = extractBalancedArray(decoded, '"upcomingEvents":');
  if (!rawArr) return [];

  let list = [];
  try {
    list = JSON.parse(rawArr);
  } catch {
    return [];
  }

  const now = Date.now();
  const items = [];

  for (const e of list) {
    const title = cleanText(e.name);
    if (!title) continue;
    const endIso = e.endsAt || null;
    if (endIso && Date.parse(endIso) < now - 86400 * 1000) continue;

    const fmtType = String(e.formatType || '').toLowerCase();
    const isDigital = fmtType === 'digital' || fmtType === 'hybrid' || /online|digital|anywhere|virtual/i.test(`${e.formatLabel || ''} ${e.location || ''}`);
    const isApac = String(e.region || '').toUpperCase() === 'APAC';
    // Focus on online/hybrid or APAC student hackathons so domestic students can realistically join!
    if (!isDigital && !isApac) continue;

    const format = fmtType === 'digital' ? 'online' : fmtType === 'hybrid' ? 'hybrid' : 'offline';
    const url =
      e.websiteUrl && /^https?:\/\//.test(e.websiteUrl)
        ? e.websiteUrl
        : e.url
          ? `https://mlh.io${e.url}`
          : SOURCE_META.url;

    const loc = cleanText(e.location || e.formatLabel || 'Global Online');
    const fullText = `${title} ${loc} ${e.formatLabel || ''} student hackathon MLH AI`;

    items.push({
      id: stableId('mlh', `mlh-${e.id || e.slug}`),
      title,
      url,
      organizer: 'MLH 官方赛季高校黑客松',
      region: 'overseas',
      format,
      location: loc,
      startDate: e.startsAt || null,
      deadline: endIso,
      dateText: cleanText(e.dateRange) || (endIso ? `截止 ${endIso.slice(0, 10)}` : '2027 Season'),
      prizeText: 'MLH 赛季奖品 + 赞助商 AI/Cloud 赛道奖金',
      prizeAmountCny: 0,
      hasCashPrize: false,
      hasResourceSupport: true,
      noCodeFriendly: detectNoCodeFriendly(fullText) || true,
      participantsCount: null,
      tags: inferTags(fullText, ['MLH', '高校友好', '黑客松', e.region || 'Global'].filter(Boolean)),
      summary: `Major League Hacking 2027 赛季官方活动（${e.formatLabel || format} · ${loc}），通常包含 Google/AWS/AI 赞助赛道与免费 API 额度。`,
      coverUrl: e.backgroundUrl || e.logoUrl || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: e.url ? `https://mlh.io${e.url}` : SOURCE_META.url }],
      isManual: false,
    });
  }

  return items.slice(0, 18);
}
