import {
  cleanText,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  formatCnyApprox,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'aivs_live',
  name: 'AIVS 赛事雷达',
  url: 'https://aivs.one/',
  category: '国内 AIGC/即梦/LibTV/TapNow/可灵官方源',
};

export async function scrapeAivsLive() {
  const res = await fetchWithTimeout('https://aivs.one/catalog.json', {}, 12000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const list = Array.isArray(json?.events) ? json.events : [];

  const now = Date.now();
  const items = [];

  for (const ev of list) {
    const title = cleanText(ev.name || ev.title || '');
    const url = cleanText(ev.url || '');
    if (!title || !/^https?:\/\//.test(url)) continue;
    // Skip devpost duplicates (handled by devpost adapter + unified prize audit)
    if (/devpost\.com/i.test(url)) continue;

    const rawDdl = cleanText(ev.deadline || ev.eventEnd || '');
    const deadlineIso = /^\d{4}-\d{2}-\d{2}/.test(rawDdl) ? `${rawDdl.slice(0, 10)}T23:59:59+08:00` : null;
    if (deadlineIso && Date.parse(deadlineIso) < now) continue;

    const rawPrize = cleanText(ev.prizePool || ev.prize || '');
    const prizeAmountCny = estimatePrizeCny(rawPrize);
    const isCash = prizeAmountCny > 0 || /现金|奖金|万元|美元|\$|€|£/.test(rawPrize);
    const slots = typeof ev.winnerSlots === 'number' && ev.winnerSlots > 0 ? ev.winnerSlots : null;

    const modeRaw = String(ev.mode || '').toLowerCase();
    const isOfflineKnown = modeRaw === 'offline' || /手机AI黑客松|独家论坛/i.test(title);
    const format = isOfflineKnown
      ? 'offline'
      : modeRaw === 'hybrid'
        ? 'hybrid'
        : modeRaw === 'online'
          ? 'online'
          : detectFormat(`${ev.location || ''} ${ev.desc || ''}`);

    const prizeText = rawPrize
      ? `${rawPrize}${prizeAmountCny > 0 && !/¥|￥|元|万/.test(rawPrize) ? `（${formatCnyApprox(prizeAmountCny)}）` : ''}${slots ? ` · ${slots} 席` : ''}`
      : slots
        ? `${slots} 个获奖名额（见详情）`
        : '奖金 / 积分激励（见活动页）';

    const desc = cleanText(ev.desc || '');
    const org = cleanText(ev.organizer || ev.platform || 'AIVS');
    const tracks = Array.isArray(ev.tracks) ? ev.tracks.map(cleanText).filter(Boolean) : [];
    const fullText = `${title} ${org} ${desc} ${rawPrize} ${tracks.join(' ')}`;

    const extraTags = [
      org,
      slots && slots >= 20 ? `多席位(${slots}名)` : '',
      ...tracks.slice(0, 2),
    ].filter(Boolean);

    const coverRaw = cleanText(ev.cover || '');
    const coverUrl = coverRaw.startsWith('/') ? `https://aivs.one${coverRaw}` : coverRaw;

    items.push({
      id: stableId('aivs', `aivs-${ev.id || url}`),
      title,
      url,
      organizer: org,
      region: /海外|global|us|uk|europe/i.test(`${ev.location || ''} ${rawPrize}`) && !/[\u4e00-\u9fa5]/.test(org)
        ? 'overseas'
        : 'domestic',
      format,
      location: cleanText(ev.location || (format === 'online' ? '全国线上' : '见官网')),
      startDate: ev.regStart && /^\d{4}-\d{2}-\d{2}/.test(ev.regStart) ? `${ev.regStart.slice(0, 10)}T00:00:00+08:00` : null,
      deadline: deadlineIso,
      dateText: deadlineIso ? `截止 ${rawDdl.slice(0, 10)}` : '近期开放',
      prizeText: prizeText.slice(0, 100),
      prizeAmountCny,
      hasCashPrize: isCash,
      hasResourceSupport: detectResourceSupport(fullText) || /积分|算力|共建/.test(rawPrize),
      noCodeFriendly: detectNoCodeFriendly(fullText) || ev.category === 'aigc',
      participantsCount: null,
      tags: inferTags(fullText, extraTags),
      summary: (desc || `${org} 官方实时活动 · ${prizeText}`).slice(0, 220),
      coverUrl,
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: SOURCE_META.url }],
      isManual: false,
      nicheBoost: slots && slots >= 20 ? 15 : 9,
    });
  }

  return items.slice(0, 40);
}
