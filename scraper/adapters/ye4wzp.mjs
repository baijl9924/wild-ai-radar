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
  id: 'ye4wzp',
  name: 'AI赛事雷达(ye4wzp)',
  url: 'https://ye4wzp.github.io/ai-contest-radar/',
  category: '全网野生聚合(独立官网/量化/国内AIGC)',
};

const OFFLINE_FOREIGN_HOSTS = /(^|\.)luma\.com$|(^|\.)lu\.ma$/i;
const LOW_SIGNAL_NOISE_RE = /(测试专用|参会指南|大会报名|见面会|meetup|hacktalk|workshop)/i;

export async function scrapeYe4wzp() {
  const res = await fetchWithTimeout('https://ye4wzp.github.io/ai-contest-radar/data/data.js', {}, 15000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = await res.text();
  const match = raw.match(/window\.__DATA__\s*=\s*(\{[\s\S]*\})\s*;?\s*$/);
  if (!match) return [];

  const parsed = JSON.parse(match[1]);
  const list = Array.isArray(parsed?.competitions) ? parsed.competitions : [];
  const now = Date.now();
  const items = [];
  const seen = new Set();

  for (const c of list) {
    const title = cleanText(c.name || '');
    const url = cleanText(c.official_url || '');
    if (!title || !/^https?:\/\//.test(url)) continue;
    if (LOW_SIGNAL_NOISE_RE.test(title)) continue;

    let host = '';
    try {
      host = new URL(url).hostname;
    } catch {
      continue;
    }
    // Skip short in-person overseas Luma hack nights unless explicitly online
    const city = cleanText(c.city || '');
    if (OFFLINE_FOREIGN_HOSTS.test(host) && !/线上|online|virtual|global/i.test(`${city} ${title}`)) continue;

    // Require a valid future deadline (prevents flooding radar with undated stale archives)
    const rawDdl = cleanText(c.deadline || c.end || '');
    if (!/^\d{4}-\d{2}-\d{2}/.test(rawDdl)) continue;
    const deadlineIso = rawDdl.includes('T') ? rawDdl : `${rawDdl.slice(0, 10)}T23:59:59+08:00`;
    if (Date.parse(deadlineIso) < now) continue;

    const dedupKey = `${host}|${title.slice(0, 28)}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const rawPrize = cleanText(c.prize || '');
    if (!rawPrize || /^(0|无|待公布|荣誉证书)$/i.test(rawPrize)) continue;

    const isNonCash = /仅证书|非现金|no[- ]cash|credits?\s*only|积分(?!.*奖金)/i.test(rawPrize);
    const prizeAmountCny = isNonCash ? 0 : estimatePrizeCny(rawPrize);
    // Focus on competitions with clear prize value or high-signal Chinese / independent AI sites
    const isIndependentSite = !/(devpost\.com|kaggle\.com|unstop\.com|modelscope\.cn|tianchi\.aliyun\.com)/i.test(host);
    if (prizeAmountCny <= 0 && !isIndependentSite) continue;

    // Skip India-only Unstop clones
    if (/unstop\.com/i.test(host) && /印度|₹|INR/i.test(`${rawPrize} ${c.description || ''}`)) continue;

    const isOverseas =
      !/\.(cn|com\.cn)$|qq\.com|feishu\.cn|larkoffice\.com|weixin|aliyun|modelscope|bilibili|jstv\.com|actiontv\.cn|wdszwd\.com|sheincorp|dingtalk|ardot\.tencent|cvmart/i.test(
        host,
      ) && !/[\u4e00-\u9fa5]/.test(cleanText(c.organizer || ''));

    const format = city
      ? /线上|online|全球|全国/i.test(city)
        ? /线下|现场/.test(city)
          ? 'hybrid'
          : 'online'
        : detectFormat(`${city} ${c.description || ''}`)
      : detectFormat(`${title} ${c.description || ''} 线上`);

    const prizeText =
      prizeAmountCny > 0 && !/¥|￥|元|万/.test(rawPrize)
        ? `${rawPrize}（${formatCnyApprox(prizeAmountCny)}）`
        : rawPrize;

    const desc = cleanText(c.description || '');
    const typeLabel = cleanText(c.type || '');
    const fullText = `${title} ${typeLabel} ${desc} ${rawPrize} ${city}`;
    const extraTags = [
      typeLabel,
      isIndependentSite ? '独立官网小众' : '',
      ...(Array.isArray(c.tags) ? c.tags.slice(0, 3) : []),
    ].filter(Boolean);

    items.push({
      id: stableId('yw', `ye4wzp-${c.id || url}`),
      title,
      url,
      organizer: cleanText(c.organizer || host),
      region: isOverseas ? 'overseas' : 'domestic',
      format,
      location: city || (isOverseas ? 'Global Online' : '全国线上'),
      startDate: c.start && /^\d{4}-\d{2}-\d{2}/.test(c.start) ? `${c.start.slice(0, 10)}T00:00:00+08:00` : null,
      deadline: deadlineIso,
      dateText: `截止 ${rawDdl.slice(0, 10)}`,
      prizeText: prizeText.slice(0, 90),
      prizeAmountCny,
      hasCashPrize: !isNonCash && (prizeAmountCny > 0 || /现金|奖金|万元|美元|\$|€/.test(rawPrize)),
      isFakeCash: isNonCash,
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, extraTags),
      summary: (desc || `${typeLabel ? `[${typeLabel}] ` : ''}${prizeText}`).slice(0, 220),
      coverUrl: '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: SOURCE_META.url }],
      isManual: false,
      nicheBoost: isIndependentSite ? 14 : 6,
    });
  }

  return items.slice(0, 55);
}
