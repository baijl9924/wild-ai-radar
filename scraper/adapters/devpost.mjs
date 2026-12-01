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

export async function scrapeDevpost() {
  const urls = [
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
        hasCashPrize: prizeAmountCny > 0 || (h.prizes_counts?.cash || 0) > 0,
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
