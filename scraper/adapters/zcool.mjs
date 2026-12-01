import {
  cleanText,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'zcool',
  name: '站酷 ZCOOL',
  url: 'https://www.zcool.com.cn/event/eventlist.do',
  category: '国内设计 / AIGC 创意小赛',
};

export async function scrapeZcool() {
  const res = await fetchWithTimeout('https://www.zcool.com.cn/event/eventlist.do?p=1');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) return [];

  const json = JSON.parse(match[1]);
  const datas = json?.props?.pageProps?.datas || [];
  const now = Date.now();
  const items = [];

  for (const d of datas) {
    const title = cleanText(d.title);
    if (!title) continue;
    const endMs = Number(d.end_time || 0);
    if (endMs && endMs < now - 86400 * 1000) continue;
    if (d.status_id && d.status_id !== 1) continue;

    const url = cleanText(d.linkAddress || `https://www.zcool.com.cn/event/eventlist.do`);
    const startIso = d.start_time ? new Date(Number(d.start_time)).toISOString() : null;
    const endIso = endMs ? new Date(endMs).toISOString() : d.end_time_label ? `${d.end_time_label}T23:59:59+08:00` : null;

    const notice = cleanText(d.notice || '');
    const typeName = cleanText(d.type_name || '创意大赛');
    const summary = `${typeName}${notice ? ` · ${notice}` : ''}${d.person_count ? ` · 当前 ${d.person_count} 人参与 / ${d.product_count || 0} 件作品` : ''}，支持用 AI 辅助视觉/IP/玩法创作。`;
    const fullText = `${title} ${summary} ${typeName}`;
    const prizeAmountCny = estimatePrizeCny(fullText);

    items.push({
      id: stableId('zc', `zcool-${d.id}`),
      title,
      url,
      organizer: '站酷 ZCOOL 联合品牌方',
      region: 'domestic',
      format: 'online',
      location: '线上投稿（站酷 ZCOOL）',
      startDate: startIso,
      deadline: endIso,
      dateText: d.start_time_label && d.end_time_label ? `${d.start_time_label} ~ ${d.end_time_label}` : notice || '征集中',
      prizeText: prizeAmountCny > 0 ? `约 ¥${prizeAmountCny.toLocaleString()}` : '品牌现金奖 / 流量曝光（见站酷页）',
      prizeAmountCny,
      hasCashPrize: true,
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: true,
      participantsCount: typeof d.person_count === 'number' ? d.person_count : null,
      tags: inferTags(fullText, ['站酷', '小比赛', 'AIGC创作', typeName]),
      summary: summary.slice(0, 220),
      coverUrl: d.fullpath_cover || d.fullpath_m_cover || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  }

  return items;
}
