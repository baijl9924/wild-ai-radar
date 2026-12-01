import {
  cleanText,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  parseDateRange,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'juejin',
  name: '稀土掘金',
  url: 'https://juejin.cn/',
  category: '国内开发者开源赏金',
};

export async function scrapeJuejin() {
  const queries = ['黑客松 报名 奖金 2026', 'AI 开发者大赛 征集 2026', 'AI 挑战赛 征文 打卡 2026'];
  const items = [];
  const seen = new Set();
  const now = Date.now();

  // 1. Official Juejin Events API (catches mini challenges like "AI技能挑战赛")
  try {
    const evRes = await fetchWithTimeout('https://api.juejin.cn/event_api/v1/event/event_list', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cursor: 0, count: 20, event_type: 0, order_type: 1 }),
    });
    if (evRes.ok) {
      const evJson = await evRes.json();
      for (const e of evJson?.data || []) {
        const title = cleanText(e.title);
        if (!title || !/挑战赛|大赛|黑客松|征文|征集|创作|技能赛|hackathon/i.test(title)) continue;
        const endSec = Number(e.event_end_time || 0);
        const startSec = Number(e.event_start_time || 0);
        const endMs = endSec > 1e12 ? endSec : endSec * 1000;
        if (endMs && endMs < now - 2 * 86400 * 1000) continue;

        const url = cleanText(e.url || `https://juejin.cn/events/all`);
        const key = `ev-${e.event_id || e.id || url}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const brief = cleanText(e.brief || '');
        const combined = `${title} ${brief}`;
        const prizeAmountCny = estimatePrizeCny(combined);
        const endIso = endMs ? new Date(endMs).toISOString() : null;
        const startIso = startSec ? new Date(startSec > 1e12 ? startSec : startSec * 1000).toISOString() : null;

        items.push({
          id: stableId('jjev', key),
          title,
          url,
          organizer: '稀土掘金官方活动',
          region: 'domestic',
          format: detectFormat(`${e.city || ''} ${combined}`),
          location: cleanText(e.city) || '线上（稀土掘金）',
          startDate: startIso,
          deadline: endIso,
          dateText: endIso ? `截止 ${endIso.slice(0, 10)}` : '进行中（掘金活动）',
          prizeText: prizeAmountCny > 0 ? `约 ¥${prizeAmountCny.toLocaleString()}` : '周边 / 奖金 / 算力（见掘金活动页）',
          prizeAmountCny,
          hasCashPrize: prizeAmountCny > 0 || /奖金|现金|京东卡/.test(combined),
          hasResourceSupport: detectResourceSupport(combined) || true,
          noCodeFriendly: detectNoCodeFriendly(combined) || true,
          participantsCount: null,
          tags: inferTags(combined, ['掘金官方', '小比赛']),
          summary: brief.slice(0, 220) || `${title} — 稀土掘金官方开发者活动/小赛。`,
          coverUrl: e.screenshot || e.image_banner_web || '',
          sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
          isManual: false,
        });
      }
    }
  } catch {}

  // 2. Juejin community contest announcements search

  for (const kw of queries) {
    const res = await fetchWithTimeout('https://api.juejin.cn/search_api/v1/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key_word: kw,
        id_type: 2,
        cursor: '0',
        limit: 12,
        search_type: 0,
        sort_type: 2, // newest
        version: 1,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const list = json?.data || [];

    for (const row of list) {
      const info = row?.result_model?.article_info;
      if (!info?.article_id) continue;
      if (seen.has(info.article_id)) continue;
      seen.add(info.article_id);

      const title = cleanText(info.title);
      const brief = cleanText(info.brief_content);
      const combined = `${title} ${brief}`;

      // Strictly keep actual contest announcements / call-for-entries, skip generic tutorials/retrospectives
      const looksLikeCall = /黑客松|大赛|挑战赛|征集|赏金|赛道|hackathon/i.test(title) &&
        /报名|征集|奖金|奖池|开启|火热|赛道|截止|启动/i.test(combined);
      const looksLikeRetrospective = /总结|复盘|获奖名单|落幕|收官|回顾|心得|教程|指南|手把手/.test(title);
      if (!looksLikeCall || looksLikeRetrospective) continue;

      // Only recent posts (within 90 days)
      const ctimeMs = Number(info.ctime || 0) * 1000;
      if (ctimeMs && now - ctimeMs > 90 * 86400 * 1000) continue;

      const { startDate, deadline } = parseDateRange(combined, '+08:00');
      if (deadline && Date.parse(deadline) < now - 2 * 86400 * 1000) continue;

      const url = `https://juejin.cn/post/${info.article_id}`;
      const prizeAmountCny = estimatePrizeCny(combined);
      const cleanPrizePhrase = combined.match(/(\d+(?:\.\d+)?\s*(?:万|W|w)?\s*(?:美金|美元|元|人民币)?\s*(?:总)?(?:奖池|奖金))/);
      const prizeText = cleanPrizePhrase
        ? cleanText(cleanPrizePhrase[1])
        : prizeAmountCny > 0
          ? `约 ¥${prizeAmountCny >= 10000 ? `${Math.round((prizeAmountCny / 10000) * 10) / 10}万` : prizeAmountCny.toLocaleString()}`
          : '见掘金原文';

      items.push({
        id: stableId('jj', `juejin-${info.article_id}`),
        title,
        url,
        organizer: '稀土掘金首发公告',
        region: 'domestic',
        format: detectFormat(combined),
        location: detectFormat(combined) === 'online' ? '线上' : '见原文公告',
        startDate,
        deadline,
        dateText: deadline ? `截止 ${deadline.slice(0, 10)}` : `发布于 ${new Date(ctimeMs || now).toISOString().slice(0, 10)}`,
        prizeText,
        prizeAmountCny,
        hasCashPrize: prizeAmountCny > 0 || /奖金|现金|奖池/.test(combined),
        hasResourceSupport: detectResourceSupport(combined),
        noCodeFriendly: detectNoCodeFriendly(combined),
        participantsCount: null,
        tags: inferTags(combined, ['掘金线索']),
        summary: brief.slice(0, 220) || title,
        coverUrl: info.cover_image || '',
        sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
        isManual: false,
      });
    }
  }

  return items;
}
