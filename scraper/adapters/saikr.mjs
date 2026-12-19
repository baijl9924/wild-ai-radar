import {
  cleanText,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  fetchWithTimeout,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'saikr',
  name: '赛氪网 AI/编程赛',
  url: 'https://www.saikr.com/vs',
  category: '国内高校 AI / 编程 / 大厂校园赛',
};

const INCLUDE_RE =
  /(人工智能|AI|AIGC|大模型|智能体|Agent|千问|Qwen|WorkBuddy|启元|黑客松|编程|算法|软件开发|具身|机器人|无人车|游戏设计|蓝桥|创客|开源|开发大赛|应用实践大赛)/i;

const EXCLUDE_RE =
  /(英语|翻译|词汇|演讲|书法|作文|文学|朗诵|数学建模|高等数学|数学竞赛|大学物理|物理竞赛|化学竞赛|地理|金融素养|财经|财会|跨境电商|礼仪|知识竞赛|知识大赛|知识巅峰赛|竞答|办公软件|计算机素养|素养赛道|素养赛项|校级分赛|预报名|校内登记|考点|考研|四六级|护眼|心理|法治|党史|环保知识|普法|青少年)/i;

function tsToIso(sec) {
  const n = Number(sec);
  if (!n || n < 1_700_000_000) return null;
  return new Date(n * 1000).toISOString();
}

export async function scrapeSaikr() {
  const endpoints = [
    'https://apiv4buffer.saikr.com/api/pc/contest/lists?class_id=0&status=1&page=1&limit=50',
    'https://apiv4buffer.saikr.com/api/pc/contest/lists?class_id=0&status=1&page=2&limit=50',
    'https://apiv4buffer.saikr.com/api/pc/contest/lists?class_id=2&status=1&page=1&limit=50',
  ];

  const responses = await Promise.all(
    endpoints.map(async (u) => {
      try {
        const res = await fetchWithTimeout(
          u,
          { headers: { Referer: 'https://www.saikr.com/' } },
          10000,
        );
        if (!res.ok) return [];
        const json = await res.json();
        return Array.isArray(json?.data?.list) ? json.data.list : [];
      } catch {
        return [];
      }
    }),
  );

  const now = Date.now();
  const seen = new Set();
  const items = [];

  for (const list of responses) {
    for (const c of list) {
      if (!c?.contest_id || seen.has(c.contest_id)) continue;
      seen.add(c.contest_id);

      const title = cleanText(c.contest_name || '');
      const labels = Array.isArray(c.labels) ? c.labels.map(cleanText).filter(Boolean) : [];
      const organiser = cleanText(c.organiser || '赛氪网收录主办方');
      const searchBlob = `${title} ${labels.join(' ')} ${organiser}`;

      if (!title || !INCLUDE_RE.test(searchBlob) || EXCLUDE_RE.test(title)) continue;

      const regEndIso = tsToIso(c.regist_end_time);
      const contestEndIso = tsToIso(c.contest_end_time);
      const deadline = regEndIso || contestEndIso;
      if (deadline && Date.parse(deadline) < now - 43200 * 1000) continue;

      const slug = cleanText(c.contest_url || '').replace(/^\//, '');
      const url = slug ? `https://www.saikr.com/${slug}` : `https://www.saikr.com/vse/${c.contest_id}`;

      const level = cleanText(c.level_name || '全国性');
      const range = cleanText(c.enter_range || '全国');
      const dateText = regEndIso
        ? `报名截止 ${regEndIso.slice(0, 10)}${contestEndIso && contestEndIso.slice(0, 10) !== regEndIso.slice(0, 10) ? ` · 比赛至 ${contestEndIso.slice(0, 10)}` : ''}`
        : deadline
          ? `截止 ${deadline.slice(0, 10)}`
          : cleanText(c.time_name || '正在报名');

      const summary = `${level} · 主办：${organiser}${labels.length ? ` · 标签：${labels.join(' / ')}` : ''} · 面向${range}高校学生与开发者。`;
      const fullText = `${title} ${summary}`;

      // Notable known high-value Saikr AI events get accurate hint boost
      const isFlagshipAi = /(启元人工智能|阿里千问|Qwen|WorkBuddy|大模型|智能体)/i.test(title);
      const prizeText = /启元人工智能/.test(title)
        ? '总奖金池 ¥21万+ · 大厂实习与企业内推（见赛氪详情）'
        : '奖金 / 算力 / 荣誉证书（见赛氪详情）';
      const prizeAmountCny = /启元人工智能/.test(title) ? 210000 : 0;

      items.push({
        id: stableId('sk', `saikr-${c.contest_id}`),
        title,
        url,
        organizer: organiser,
        region: 'domestic',
        format: detectFormat(`${fullText} 线上`),
        location: `${range}线上（赛氪）`,
        startDate: tsToIso(c.regist_start_time),
        deadline,
        dateText,
        prizeText,
        prizeAmountCny,
        hasCashPrize: prizeAmountCny > 0,
        hasResourceSupport: detectResourceSupport(fullText) || isFlagshipAi,
        noCodeFriendly: detectNoCodeFriendly(fullText) || /千问|WorkBuddy|创作挑战赛/i.test(title),
        participantsCount: null,
        tags: inferTags(fullText, ['赛氪', '高校友好', ...labels.slice(0, 2)]),
        summary: summary.slice(0, 220),
        coverUrl: cleanText(c.thumb_pic || ''),
        sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
        isManual: false,
        nicheBoost: isFlagshipAi ? 16 : 6,
      });
    }
  }

  return items.slice(0, 20);
}
