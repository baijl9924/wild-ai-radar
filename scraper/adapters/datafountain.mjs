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
  id: 'datafountain',
  name: 'DataFountain',
  url: 'https://www.datafountain.cn/competitions',
  category: '国内政企与科研 AI 赛',
};

export async function scrapeDataFountain() {
  const apiUrl = 'https://www.datafountain.cn/api/competitions?page=1&per_page=40&state=in_service';
  const res = await fetchWithTimeout(apiUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const list = json?.cmpt?.competitions || [];

  const now = Date.now();
  const items = [];

  for (const c of list) {
    const title = cleanText(c.title);
    if (!title) continue;
    // Skip eternal evergreen training benchmarks (endTime in 2030/2099) unless they have real cash rewards
    const endYear = Number(String(c.endTime || '').slice(0, 4));
    const isPerpetual = endYear >= 2029;
    const rewardText = cleanText(c.reward && c.reward !== '0' ? c.reward : '');
    const prizeAmountCny = estimatePrizeCny(rewardText);
    if (isPerpetual && prizeAmountCny === 0) continue;

    const endIso = !isPerpetual && c.endTime ? c.endTime : null;
    if (endIso && Date.parse(endIso) < now - 2 * 86400 * 1000) continue;

    const url = `https://www.datafountain.cn/competitions/${c.id}`;
    const organizers = Array.isArray(c.organizers)
      ? c.organizers.map((o) => cleanText(o.name || o.title || '')).filter(Boolean).join(' × ')
      : '';
    const rawTags = [
      ...(Array.isArray(c.tags) ? c.tags.map((t) => cleanText(t.nameCn || t.nameEn || '')) : []),
      cleanText(c.typeLabel || ''),
    ].filter(Boolean);

    const summary = cleanText(c.subTitle) || `${rawTags.join(' · ') || 'DataFountain 行业 AI 竞赛'}`;
    const fullText = `${title} ${summary} ${rewardText} ${organizers} ${rawTags.join(' ')}`;

    items.push({
      id: stableId('df', `df-${c.id}`),
      title,
      url,
      organizer: organizers || 'DataFountain 生态',
      region: 'domestic',
      format: 'online',
      location: '线上（DataFountain）',
      startDate: c.startTime || null,
      deadline: endIso,
      dateText: endIso
        ? `${String(c.startTime || '').slice(0, 10) || '进行中'} ~ ${endIso.slice(0, 10)}`
        : '长期开放（奖池赛）',
      prizeText: rewardText || '证书 / 奖励（见赛题页）',
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /万|元|现金|奖金/.test(rewardText),
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: typeof c.users === 'number' && c.users > 0 ? c.users : null,
      tags: inferTags(fullText, ['DataFountain', ...rawTags.slice(0, 2)]),
      summary: summary.slice(0, 220),
      coverUrl: c.icon || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  }

  return items;
}
