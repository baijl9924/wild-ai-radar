import {
  cleanText,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  formatCnyApprox,
  inferTags,
  parseDateRange,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'devpost',
  name: 'Devpost',
  url: 'https://devpost.com/hackathons',
  category: '海外线上美元赛',
};

function stripHtml(s = '') {
  return cleanText(String(s).replace(/<[^>]+>/g, ''));
}

const FAKE_CASH_PAGE_RE =
  /(this is not a cash prize|this is a no[- ]cash prize|no[- ]cash prize|momen (?:ai )?(?:\(platform )?credits|pcbway gift card|interview cake license|codecrafters.*vip membership|in platform credits|non[- ]cash prizes? only)/i;
const RESTRICTED_PAGE_RE =
  /(aws partner(?:ship| central)?.*(?:only|employees|organizations|network)|high school students? only|teenage builders|ages 13[-–]18|produced by the csai research team|zimbabwe|citizens of india only|only specific countries\/territories included|students from local universities|singapore residents? only|north american? participants only|us residents? only)/i;
const TEAM_REQUIRED_RE = /team required:\s*[2-9]|team size:\s*[2-9]/i;

export async function auditDevpostPrizePage(item) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(item.url, { signal: controller.signal });
    if (!res.ok) return item;
    const html = await res.text();
    const text = cleanText(
      html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' '),
    );
    const isFakeCash = FAKE_CASH_PAGE_RE.test(text);
    const isRestricted =
      RESTRICTED_PAGE_RE.test(text) ||
      /aws partnership|csai research/i.test(item.title || '');
    const isTeamRequired = TEAM_REQUIRED_RE.test(text);

    const regsMatch = text.match(/Participants\s*\((\d+)\)/i);
    const liveParticipants = regsMatch ? Number(regsMatch[1]) : item.participantsCount;

    const nextTags = [...(item.tags || [])];
    let nextPrizeText = item.prizeText;
    let nextCash = item.hasCashPrize;
    let nextCny = item.prizeAmountCny;
    let nextSummary = item.summary;

    if (isFakeCash) {
      nextCash = false;
      nextCny = 0;
      if (!nextPrizeText.startsWith('[非现金')) {
        nextPrizeText = `[非现金/代金券] ${item.prizeText}`;
      }
      if (!nextTags.includes('仅代金券/非现金')) nextTags.push('仅代金券/非现金');
      if (!nextSummary.includes('非现金')) {
        nextSummary = `⚠️ 官网核验为非现金代金券/会员订阅 · ${item.summary}`;
      }
    }
    if (isRestricted) {
      if (!nextTags.includes('资格受限')) nextTags.push('资格受限');
    }
    if (isTeamRequired && !nextTags.includes('需组队')) {
      nextTags.push('需组队');
    }

    return {
      ...item,
      prizeText: nextPrizeText,
      prizeAmountCny: nextCny,
      hasCashPrize: nextCash,
      isFakeCash,
      participantsCount: liveParticipants,
      tags: nextTags.slice(0, 7),
      summary: nextSummary.slice(0, 220),
    };
  } catch {
    return item;
  } finally {
    clearTimeout(timer);
  }
}

export async function scrapeDevpost() {
  const urls = [
    'https://devpost.com/api/hackathons?status[]=open&challenge_type[]=online&order_by=recently-added&per_page=24',
    'https://devpost.com/api/hackathons?status[]=open&status[]=upcoming&themes[]=Machine%20Learning%2FAI&challenge_type[]=online&order_by=recently-added&per_page=24',
    'https://devpost.com/api/hackathons?status[]=open&status[]=upcoming&themes[]=Machine%20Learning%2FAI&challenge_type[]=online&order_by=prize-amount&per_page=10',
    'https://devpost.com/api/hackathons?status[]=open&themes[]=Beginner%20Friendly&challenge_type[]=online&order_by=recently-added&per_page=16',
    'https://devpost.com/api/hackathons?status[]=open&themes[]=Social%20Good&challenge_type[]=online&order_by=recently-added&per_page=12',
    'https://devpost.com/api/hackathons?status[]=open&themes[]=Low%2FNo%20Code&challenge_type[]=online&order_by=recently-added&per_page=12',
    'https://devpost.com/api/hackathons?status[]=open&themes[]=Open%20Ended&challenge_type[]=online&order_by=recently-added&per_page=14',
    'https://devpost.com/api/hackathons?status[]=open&themes[]=Gaming&challenge_type[]=online&order_by=recently-added&per_page=10',
    'https://devpost.com/api/hackathons?status[]=open&themes[]=Productivity&challenge_type[]=online&order_by=recently-added&per_page=12',
    'https://devpost.com/api/hackathons?status[]=open&themes[]=Education&challenge_type[]=online&order_by=recently-added&per_page=12',
    'https://devpost.com/api/hackathons?status[]=open&themes[]=Design&challenge_type[]=online&order_by=recently-added&per_page=10',
  ];

  const seen = new Set();
  const items = [];

  for (const apiUrl of urls) {
    const res = await fetchWithTimeout(apiUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const list = json?.hackathons || [];

    for (const h of list) {
      if (seen.has(h.id)) continue;
      seen.add(h.id);
      if (h.open_state === 'ended') continue;

      const title = cleanText(h.title);
      const url = cleanText(h.url);
      if (!title || !url) continue;

      const prizeClean = stripHtml(h.prize_amount || '');
      const prizeAmountCny = estimatePrizeCny(prizeClean);
      const loc = cleanText(h.displayed_location?.location || 'Online');
      const format = detectFormat(loc);
      const dateText = cleanText(h.submission_period_dates || h.time_left_to_submission || '');
      const { startDate, deadline } = parseDateRange(dateText, 'Z');

      const themeNames = (h.themes || []).map((t) => cleanText(t.name)).filter(Boolean);
      const thumb = h.thumbnail_url
        ? h.thumbnail_url.startsWith('//')
          ? `https:${h.thumbnail_url}`
          : h.thumbnail_url
        : '';

      const prizeText = prizeAmountCny > 0
        ? `${prizeClean}（${formatCnyApprox(prizeAmountCny)}）`
        : h.prizes_counts?.other
          ? `${h.prizes_counts.other} 项非现金/工具奖品`
          : '社区荣誉 / 奖品见详情';

      const summary = `${h.organization_name ? `主办：${h.organization_name} · ` : ''}${h.time_left_to_submission ? `${h.time_left_to_submission} · ` : ''}${themeNames.join(' / ')}`;
      const fullText = `${title} ${summary} ${prizeClean} ${loc}`;

      items.push({
        id: stableId('dp', `devpost-${h.id}`),
        title,
        url,
        organizer: cleanText(h.organization_name) || 'Devpost Organizer',
        region: 'overseas',
        format,
        location: loc,
        startDate,
        deadline,
        dateText: dateText || h.time_left_to_submission || 'Open',
        prizeText,
        prizeAmountCny,
        hasCashPrize: prizeAmountCny > 0,
        hasResourceSupport: detectResourceSupport(fullText) || (h.prizes_counts?.other || 0) > 0,
        noCodeFriendly: detectNoCodeFriendly(fullText),
        participantsCount: typeof h.registrations_count === 'number' ? h.registrations_count : null,
        tags: inferTags(fullText, ['海外美元', ...themeNames.slice(0, 3)]),
        summary: summary.slice(0, 220),
        coverUrl: thumb,
        sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
        isManual: false,
      });
    }
  }

  return items;
}
