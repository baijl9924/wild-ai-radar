import {
  cleanText,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'aitop100',
  name: 'AITOP100',
  url: 'https://www.aitop100.cn/activity/index.html',
  category: '国内野生 AI 创作赛',
};

function parseChinaDateTime(s = '') {
  const m = cleanText(s).match(/^(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}:\d{2}))?/);
  if (!m) return null;
  return `${m[1]}T${m[2] || '23:59:59'}+08:00`;
}

export async function scrapeAiTop100() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();

  const marker = 'window.__INITIAL_STATE__ = ';
  const idx = html.indexOf(marker);
  if (idx === -1) return [];

  const rest = html.slice(idx + marker.length);
  const endIdx = rest.indexOf('</script>');
  if (endIdx === -1) return [];

  const state = JSON.parse(rest.slice(0, endIdx).trim().replace(/;$/, ''));
  const rawList = [
    ...(state?.activityStore?.activityLists?.data || []),
    ...(state?.activityStore?.selectLists?.data || []),
  ];

  const now = Date.now();
  const seen = new Set();
  const items = [];

  for (const a of rawList) {
    const title = cleanText(a.name);
    if (!title || seen.has(a.id || title)) continue;
    seen.add(a.id || title);

    const labels = (a.actLabel || []).map((l) => cleanText(l.name)).filter(Boolean);
    const labelStr = labels.join(' ');
    const isCompetition =
      /大赛|比赛|挑战赛|黑客松|征集|共创计划|创作赛|竞赛|奖/.test(`${title} ${labelStr}`) ||
      Boolean(a.cashFlag);
    if (!isCompetition) continue;

    const startIso = parseChinaDateTime(a.startTime);
    const endIso = parseChinaDateTime(a.endTime);
    if (endIso && Date.parse(endIso) < now - 3 * 86400 * 1000) continue;
    if (a.actStatus === 3 && !endIso) continue;

    const url = a.url && /^https?:\/\//.test(a.url)
      ? a.url
      : `https://www.aitop100.cn/activity/index.html`;
    const cashNum = Number(a.cashNumber || 0);
    const prizeText = cashNum > 0
      ? `现金奖池 ¥${cashNum.toLocaleString()}`
      : a.cashFlag
        ? '设现金奖励（见详情）'
        : '见活动详情';

    const loc = cleanText(a.actAddress) || '线上';
    const format = detectFormat(loc);
    const dateText = startIso && endIso
      ? `${startIso.slice(0, 10)} ~ ${endIso.slice(0, 10)}`
      : endIso
        ? `截止 ${endIso.slice(0, 10)}`
        : '进行中';

    const summary = cleanText(a.description) || `${a.actTypeName ? `[${a.actTypeName}] ` : ''}${labels.join(' · ') || 'AI 创作与应用赛事'}`;
    const fullText = `${title} ${summary} ${labelStr} ${prizeText}`;

    items.push({
      id: stableId('ai100', `aitop100-${a.id || title}`),
      title,
      url,
      organizer: 'AITOP100 赛事收录',
      region: 'domestic',
      format,
      location: loc,
      startDate: startIso,
      deadline: endIso,
      dateText,
      prizeText,
      prizeAmountCny: cashNum || estimatePrizeCny(fullText),
      hasCashPrize: Boolean(a.cashFlag) || cashNum > 0,
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText) || /绘画|视频|写作|音乐|创作/.test(fullText),
      participantsCount: null,
      tags: inferTags(fullText, labels.slice(0, 3)),
      summary: summary.slice(0, 220),
      coverUrl: a.imgUrl || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  }

  return items;
}
