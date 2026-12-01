import {
  cleanText,
  detectNoCodeFriendly,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  parseDateRange,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'shejijingsai',
  name: '设计竞赛网',
  url: 'https://www.shejijingsai.com/',
  category: '国内 AI 影像 / 文创 / IP 小赛',
};

const CONTEST_RE = /(大赛|竞赛|征集|挑战赛|比赛|设计奖|创意奖)/;
const AI_OR_CREATIVE_RE = /(\bai\b|aigc|人工智能|影像|叙事|数字|动漫|漫画|短片|短视频|动画|ip|吉祥物|文创|交互|游戏|创新设计|视觉)/i;
const SKIP_RE = /(获奖名单|获奖作品|结果公示|揭晓|课程展|作业展|毕业设计|作品展|工作室|创意作品|评委|回顾|专访)/;

function stripHtml(s = '') {
  return cleanText(String(s).replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))));
}

export async function scrapeShejijingsai() {
  const urls = [
    'https://www.shejijingsai.com/wp-json/wp/v2/posts?search=AI&per_page=20',
    'https://www.shejijingsai.com/wp-json/wp/v2/posts?search=%E5%BE%81%E9%9B%86&per_page=15',
  ];

  const now = Date.now();
  const seen = new Set();
  const items = [];

  for (const apiUrl of urls) {
    const res = await fetchWithTimeout(apiUrl);
    if (!res.ok) continue;
    const posts = await res.json();
    if (!Array.isArray(posts)) continue;

    for (const p of posts) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);

      const title = stripHtml(p.title?.rendered || '');
      const excerpt = stripHtml(p.excerpt?.rendered || '');
      if (!title || SKIP_RE.test(title)) continue;
      if (!CONTEST_RE.test(title) || !AI_OR_CREATIVE_RE.test(`${title} ${excerpt}`)) continue;

      const pubTs = Date.parse(p.date || '');
      if (pubTs && now - pubTs > 45 * 86400 * 1000) continue;

      const combined = `${title} ${excerpt}`;
      const { startDate, deadline } = parseDateRange(combined, '+08:00');
      if (deadline && Date.parse(deadline) < now - 2 * 86400 * 1000) continue;

      const prizeAmountCny = estimatePrizeCny(combined);
      const prizeMatch = combined.match(/((?:总奖池|总奖金|奖金池|最高奖金|最高|奖金)[^，,。；\n]{2,18})/);

      items.push({
        id: stableId('sj', `shejijingsai-${p.id}`),
        title,
        url: p.link,
        organizer: '设计竞赛网收录主办方',
        region: 'domestic',
        format: 'online',
        location: '全国线上投稿',
        startDate: startDate || p.date || null,
        deadline,
        dateText: deadline ? `截止 ${deadline.slice(0, 10)}` : `发布于 ${String(p.date || '').slice(0, 10)} · 征集中`,
        prizeText: prizeMatch
          ? cleanText(prizeMatch[1])
          : prizeAmountCny > 0
            ? `约 ¥${prizeAmountCny >= 10000 ? `${Math.round((prizeAmountCny / 10000) * 10) / 10}万` : prizeAmountCny.toLocaleString()}`
            : '现金奖 / 荣誉证书（见设计竞赛网）',
        prizeAmountCny,
        hasCashPrize: prizeAmountCny > 0 || /奖金|现金|元|万/.test(combined),
        hasResourceSupport: false,
        noCodeFriendly: detectNoCodeFriendly(combined) || true,
        participantsCount: null,
        tags: inferTags(combined, ['小比赛', '设计竞赛网', 'AIGC创作']),
        summary: excerpt.slice(0, 220) || title,
        coverUrl: '',
        sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: p.link }],
        isManual: false,
      });
    }
  }

  return items.slice(0, 12);
}
