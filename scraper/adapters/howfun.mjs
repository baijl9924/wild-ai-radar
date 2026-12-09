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
  id: 'howfun',
  name: 'HowFun 核验雷达',
  url: 'https://race.howfun.cn/',
  category: '国内人工核验 AI 赛(含激励计划/黑客松)',
};

export async function scrapeHowfun() {
  const res = await fetchWithTimeout('https://race.howfun.cn/api/events.json', {}, 12000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const list = Array.isArray(json?.events) ? json.events : [];

  const now = Date.now();
  const items = [];

  for (const ev of list) {
    if (ev.status === 'closed' || ev.status === 'ended') continue;
    const title = cleanText(ev.title || ev.name || '');
    const url = cleanText(ev.url || ev.official_url || '');
    if (!title || !/^https?:\/\//.test(url)) continue;

    // Skip archived 2023/2025 entries without a 2026+ deadline
    const rawDdl = cleanText(ev.deadline || ev.registration_deadline || '');
    const deadlineIso = /^\d{4}-\d{2}-\d{2}/.test(rawDdl) ? `${rawDdl.slice(0, 10)}T23:59:59+08:00` : null;
    if (deadlineIso && Date.parse(deadlineIso) < now) continue;
    if (!deadlineIso && /202[345]/.test(title)) continue;

    const rawPrize = cleanText(ev.prize || ev.prize_pool || '');
    const prizeAmountCny = estimatePrizeCny(rawPrize);
    const hasIncentive = /激励金|奖金|现金|元|万|\$|USD/i.test(rawPrize);

    const fmtRaw = String(ev.format || ev.mode || '').toLowerCase();
    const format =
      fmtRaw === 'online' || fmtRaw === 'offline' || fmtRaw === 'hybrid'
        ? fmtRaw
        : detectFormat(`${title} ${ev.location || ''} ${ev.summary || ''}`);

    const isOverseas =
      /dorahacks\.io|devpost\.com|kaggle\.com/i.test(url) && !/[\u4e00-\u9fa5]/.test(title);

    const prizeText = rawPrize
      ? prizeAmountCny > 0 && !/¥|￥|元|万/.test(rawPrize)
        ? `${rawPrize}（${formatCnyApprox(prizeAmountCny)}）`
        : rawPrize
      : '官方激励/奖金见官网';

    const summary = cleanText(ev.summary || ev.description || '');
    const fullText = `${title} ${summary} ${rawPrize} ${ev.organizer || ''}`;

    items.push({
      id: stableId('hf', `howfun-${ev.id || url}`),
      title,
      url,
      organizer: cleanText(ev.organizer || 'HowFun 核验收录'),
      region: isOverseas ? 'overseas' : 'domestic',
      format,
      location: cleanText(ev.location || (format === 'online' ? '全国线上' : '见官网')),
      startDate: ev.start && /^\d{4}-\d{2}-\d{2}/.test(ev.start) ? `${ev.start.slice(0, 10)}T00:00:00+08:00` : null,
      deadline: deadlineIso,
      dateText: deadlineIso ? `截止 ${rawDdl.slice(0, 10)}` : '长期开放 / 滚动评奖',
      prizeText: prizeText.slice(0, 100),
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || hasIncentive,
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, ['人工核验', /激励/.test(title + rawPrize) ? '达标激励' : ''].filter(Boolean)),
      summary: (summary || `HowFun 每日人工核验在架赛事 · ${prizeText}`).slice(0, 220),
      coverUrl: '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: SOURCE_META.url }],
      isManual: false,
      nicheBoost: /天工计划|鸿蒙智能体|激励/.test(title) ? 16 : 8,
    });
  }

  return items.slice(0, 35);
}
