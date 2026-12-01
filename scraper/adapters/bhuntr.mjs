import {
  cleanText,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  fetchWithTimeout,
  formatCnyApprox,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'bhuntr',
  name: '奖金猎人',
  url: 'https://bhuntr.com/tw/competitions',
  category: '港澳台 / 华语创意与黑客松',
};

const TECH_AI_RE = /\bai\b|人工智慧|人工智能|黑客松|駭客松|hackathon|程式|軟體|软件|數據|数据|科技|數位|数字|創客|创客|\bllm\b|\bagent\b|生成式|機器人|机器人|\bapp\b|演算法|算法|\biot\b|coding|資安|資訊|創新應用|创新应用|e化系統|數位轉型|ai繪圖|ai影音|ai短片|遊戲開發|游戏开发/i;
const EXCLUDE_NON_TECH_RE = /攝影比賽|摄影比赛|繪畫比賽|绘画比赛|徵文|征文|書法|书法|朗讀|朗读|海報設計|海报设计|Logo設計|菊展|迷因梗圖/i;

const FX_TO_CNY = {
  CNY: 1,
  RMB: 1,
  USD: 7.2,
  TWD: 0.225,
  HKD: 0.92,
  EUR: 7.8,
  JPY: 0.048,
  SGD: 5.35,
  GBP: 9.1,
};

function parseEpoch(val) {
  if (!val) return null;
  if (typeof val === 'number') {
    const ms = val > 1e12 ? val : val * 1000;
    return new Date(ms).toISOString();
  }
  const ts = Date.parse(String(val));
  return Number.isNaN(ts) ? null : new Date(ts).toISOString();
}

export async function scrapeBhuntr() {
  const apiUrl = 'https://api.bhuntr.com/cms/bhuntr/contest?limit=40&page=1&sort=deadline';
  const res = await fetchWithTimeout(apiUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const list = json?.payload?.list || [];

  const now = Date.now();
  const items = [];

  for (const b of list) {
    const title = cleanText(b.title);
    if (!title) continue;
    const rawTags = Array.isArray(b.tags) ? b.tags.map(cleanText).filter(Boolean) : [];
    const checkText = `${title} ${rawTags.join(' ')}`;
    if (!TECH_AI_RE.test(checkText) || EXCLUDE_NON_TECH_RE.test(title)) continue;

    const deadlineIso =
      parseEpoch(b.submitEndTime) ||
      parseEpoch(b.overallEndTime) ||
      parseEpoch(b.activityEndTime);
    if (deadlineIso && Date.parse(deadlineIso) < now - 86400 * 1000) continue;

    const startIso = parseEpoch(b.submitStartTime) || parseEpoch(b.overallStartTime);
    const bhUrl = b.alias ? `https://bhuntr.com/tw/competitions/${b.alias}` : SOURCE_META.url;
    const url = b.officialUrl && /^https?:\/\//.test(b.officialUrl) ? b.officialUrl : bhUrl;

    const cur = String(b.currency || 'TWD').toUpperCase();
    const total = Number(b.prizeTotal || b.prizeTop || 0);
    const rate = FX_TO_CNY[cur] || 0.225;
    const prizeAmountCny = total > 0 ? Math.round(total * rate) : 0;
    const prizeText =
      total > 0
        ? `总奖金 ${cur} ${total.toLocaleString()}（${formatCnyApprox(prizeAmountCny)}）`
        : '奖金 / 荣誉见详情页';

    const loc = cleanText([b.location, b.city].filter(Boolean).join(' · ')) || '华语区 / 线上';
    const format = detectFormat(`${loc} ${title} 线上`);
    const summary = `${b.organizerTitle ? `主办：${cleanText(b.organizerTitle)} · ` : ''}${rawTags.slice(0, 5).join(' / ') || '港澳台及华语区 AI 与科技创意征件'}`;
    const fullText = `${title} ${summary} ${prizeText} ${loc}`;

    items.push({
      id: stableId('bh', `bhuntr-${b.id}`),
      title,
      url,
      organizer: cleanText(b.organizerTitle) || '奖金猎人收录主办方',
      region: /taiwan|hong kong|macau|china|台湾|香港|澳门|中国/i.test(loc) ? 'domestic' : 'overseas',
      format,
      location: loc,
      startDate: startIso,
      deadline: deadlineIso,
      dateText: deadlineIso ? `截稿 ${deadlineIso.slice(0, 10)}` : '征件进行中',
      prizeText,
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0,
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText) || /創意|创意|徵件|征件|學生|学生/.test(fullText),
      participantsCount: null,
      tags: inferTags(fullText, ['奖金猎人', '港澳台/华语', ...rawTags.slice(0, 2)]),
      summary: summary.slice(0, 220),
      coverUrl: b.coverImage?.url || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: bhUrl }],
      isManual: false,
    });
  }

  return items;
}
