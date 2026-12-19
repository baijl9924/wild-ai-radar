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
  id: 'aicontest',
  name: '全球AI大赛',
  url: 'https://aicontest.nietzsci.com/china/',
  category: 'Kaggle/Zindi/天池/魔搭(已核中国大陆可报)',
};

const DOMESTIC_PLATFORMS = new Set(['天池', '魔搭', '华为云', '开放原子', 'DataFountain', '飞桨', '和鲸']);
const RESTRICTED_AUDIENCE_RE = /(AWS\s*合作伙伴|仅限.*员工|限.*公民|限印度|限美国|限津巴布韦|限高中生|限\s*13~19)/i;

function parseDeadlineIso(it) {
  if (it.deadline_at) {
    const d = String(it.deadline_at).trim();
    if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(d)) {
      const normalized = d.replace(/\s+/, 'T');
      return normalized.length === 16 ? `${normalized}:00Z` : `${normalized}Z`;
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(d)) {
      return /(Z|[+-]\d{2}:\d{2})$/.test(d) ? d : `${d}Z`;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      return `${d}T23:59:59+08:00`;
    }
  }
  if (it.deadline_date && /^\d{4}-\d{2}-\d{2}$/.test(String(it.deadline_date).trim())) {
    return `${String(it.deadline_date).trim()}T23:59:59+08:00`;
  }
  return null;
}

function extractOrgName(org) {
  if (!org) return '';
  if (typeof org === 'string') return cleanText(org);
  if (typeof org === 'object') return cleanText(org.name || org.title || '');
  return '';
}

export async function scrapeAiContest() {
  const allItems = [];
  const seen = new Set();

  for (let pg = 1; pg <= 3; pg++) {
    const res = await fetchWithTimeout(
      `https://aicontest.nietzsci.com/wp-json/aic/v1/contests?per_page=30&page=${pg}`,
      {},
      12000,
    );
    if (!res.ok) {
      if (pg === 1) throw new Error(`HTTP ${res.status}`);
      break;
    }
    const json = await res.json();
    const list = Array.isArray(json?.items) ? json.items : [];
    if (!list.length) break;
    for (const it of list) {
      if (!it?.id || seen.has(it.id)) continue;
      seen.add(it.id);
      allItems.push(it);
    }
    if (list.length < 30) break;
  }

  const now = Date.now();
  const active = allItems.filter((it) => {
    const statusKey = typeof it.status === 'object' ? String(it.status?.key || '') : String(it.status || '');
    if (statusKey === 'ended' || statusKey === 'closed' || statusKey === 'expired') return false;
    // Drop competitions explicitly ineligible for Mainland China
    if (it.china_ok === 'no' || it.china_ok === false) return false;
    const ddl = parseDeadlineIso(it);
    if (ddl && !Number.isNaN(Date.parse(ddl)) && Date.parse(ddl) < now) return false;
    return true;
  });

  // Sort by lowest participant count first so we prioritize enriching direct official URLs for ultra-low-competition gems
  const sortedForDetail = [...active].sort((a, b) => {
    const pa = typeof a.participants === 'number' && a.participants > 0 ? a.participants : 999999;
    const pb = typeof b.participants === 'number' && b.participants > 0 ? b.participants : 999999;
    return pa - pb;
  });

  const detailIds = new Set(sortedForDetail.slice(0, 28).map((x) => x.id));
  const detailMap = new Map();

  await Promise.all(
    [...detailIds].map(async (id) => {
      try {
        const res = await fetchWithTimeout(
          `https://aicontest.nietzsci.com/wp-json/aic/v1/contests/${id}`,
          {},
          7000,
        );
        if (res.ok) {
          detailMap.set(id, await res.json());
        }
      } catch {
        // fallback to list metadata
      }
    }),
  );

  const items = [];
  for (const it of active) {
    const det = detailMap.get(it.id) || {};
    const title = cleanText(it.title);
    if (!title) continue;

    const officialUrl = cleanText(det.official_url || det.url || det.source_url || '');
    const fallbackUrl = det.slug
      ? `https://aicontest.nietzsci.com/contest/${det.slug}/`
      : `https://aicontest.nietzsci.com/china/`;
    const url = /^https?:\/\//.test(officialUrl) ? officialUrl : fallbackUrl;

    const platform = cleanText(it.platform || '');
    const audience = cleanText(it.audience || '');
    const orgName = extractOrgName(it.org) || extractOrgName(det.org);
    const isRestricted = RESTRICTED_AUDIENCE_RE.test(audience);
    const isDomestic =
      DOMESTIC_PLATFORMS.has(platform) ||
      /中国大陆|字节|华为|阿里|腾讯|百度|高德|知乎|商汤|智谱|火山/.test(`${orgName} ${audience} ${title}`) ||
      /\.(cn|com\.cn)(\/|$)/i.test(url);

    const prizeUsd = typeof it.prize_usd === 'number' ? it.prize_usd : 0;
    const rawPrize = cleanText(it.prize_text || it.prize_short || '');
    const isNonCash =
      /非现金|points|积分|Mac Studio|credit|仅证书/i.test(rawPrize) ||
      (prizeUsd <= 0 && !/¥|￥|\$|€|£|万|元/.test(rawPrize));

    const prizeAmountCny = isNonCash
      ? 0
      : Math.max(estimatePrizeCny(rawPrize), prizeUsd > 0 ? Math.round(prizeUsd * 7.2) : 0);

    const prizeBreakdown = Array.isArray(det.prizes)
      ? det.prizes
          .slice(0, 3)
          .map((p) => `${p.name || ''}${p.amount || ''}${p.count > 1 ? `×${p.count}` : ''}`)
          .filter(Boolean)
          .join(' / ')
      : '';

    const prizeText = isNonCash
      ? `[非现金] ${rawPrize || '实物/积分奖品'}`
      : prizeBreakdown
        ? `${rawPrize || formatCnyApprox(prizeAmountCny)}（${prizeBreakdown}）`
        : rawPrize
          ? `${rawPrize}${prizeAmountCny > 0 && !/¥|￥|元/.test(rawPrize) ? `（${formatCnyApprox(prizeAmountCny)}）` : ''}`
          : '奖金见官网';

    const participantsCount =
      typeof it.participants === 'number' && it.participants > 0 ? it.participants : null;

    const ddl = parseDeadlineIso(it);
    const dateText = cleanText(it.deadline_bj ? `截止 ${it.deadline_bj} (北京时间)` : ddl ? `截止 ${ddl.slice(0, 10)}` : '进行中');

    const summaryParts = [
      cleanText(it.summary || ''),
      platform ? `平台：${platform}` : '',
      it.china_ok === 'yes' ? '已核实中国大陆可报' : '',
      audience ? `资格：${audience}` : '',
    ].filter(Boolean);
    const summary = summaryParts.join(' · ');

    const fullText = `${title} ${summary} ${platform} ${audience} ${prizeText}`;
    const extraTags = [
      platform || 'AI大赛',
      it.china_ok === 'yes' ? '大陆可报' : '',
      participantsCount != null && participantsCount <= 150 ? '低竞争' : '',
      isNonCash ? '仅代金券/非现金' : '',
      isRestricted ? '资格受限' : '',
      /学生|本科|高校/.test(audience) ? '高校友好' : '',
    ].filter(Boolean);

    items.push({
      id: stableId('aic', `aic-${it.no || it.id}`),
      title,
      url,
      organizer: orgName || platform || '全球AI大赛',
      region: isDomestic ? 'domestic' : 'overseas',
      format: detectFormat(`${it.format_name || ''} ${audience} 线上`),
      location: isDomestic ? `线上（${platform || '国内'}）` : `Global Online (${platform || 'International'})`,
      startDate: null,
      deadline: ddl,
      dateText,
      prizeText,
      prizeAmountCny,
      hasCashPrize: !isNonCash && prizeAmountCny > 0,
      isFakeCash: isNonCash,
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount,
      tags: inferTags(fullText, extraTags),
      summary: summary.slice(0, 220),
      coverUrl: cleanText(it.cover || ''),
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: fallbackUrl }],
      isManual: false,
      nicheBoost: participantsCount != null && participantsCount <= 80 && !isNonCash && !isRestricted ? 18 : 6,
    });
  }

  return items;
}
