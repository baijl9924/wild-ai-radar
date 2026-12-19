import * as cheerio from 'cheerio';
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
  id: 'newunivs',
  name: '大学生竞赛网',
  url: 'https://www.newunivs.com/',
  category: '国内高校 / 协会科技小赛',
};

const AI_TECH_RE = /\bai\b|人工智能|数字化|数字艺术|大数据|编程|软件|算法|计算机|大模型|机器人|智能体|aigc|短视频|微短剧|短剧|漫剧|动画|二次元|影像|微电影|元宇宙|创客|黑客松|信息科技|科技创新|物联网|小程序/i;
const EXCLUDE_EXAM_RE = /宪法|普通话|心理|教资|外交|国学|英语|词汇|翻译|书法|作文|朗诵|知识竞赛|科普竞赛|职业规划|大纲|修订通知/i;

export async function scrapeNewUnivs() {
  const res = await fetchWithTimeout(SOURCE_META.url, {}, 25000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const seen = new Set();
  const items = [];

  $('a[href^="https://www.newunivs.com/"]').each((_, el) => {
    const $a = $(el);
    const url = cleanText($a.attr('href') || '');
    if (!/\/\d+\.html$/.test(url) || seen.has(url)) return;

    const title = cleanText($a.text()).replace(/^关于举办\s*/, '').replace(/的通知$/, '');
    if (!title || title.length < 7 || title.length > 70) return;
    if (!AI_TECH_RE.test(title) || EXCLUDE_EXAM_RE.test(title)) return;
    if (/202[0-5]/.test(title) && !/202[6-7]/.test(title)) return;

    seen.add(url);
    const prizeAmountCny = estimatePrizeCny(title);

    items.push({
      id: stableId('nu', url),
      title,
      url,
      organizer: '大学生竞赛网收录（高校/协会）',
      region: 'domestic',
      format: 'online',
      location: '全国高校线上',
      startDate: null,
      deadline: null,
      dateText: '近期报名（见大学生竞赛网）',
      prizeText: prizeAmountCny > 0 ? `约 ¥${prizeAmountCny.toLocaleString()}` : '证书 / 奖金（见赛事简章）',
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0,
      hasResourceSupport: detectResourceSupport(title),
      noCodeFriendly: detectNoCodeFriendly(title) || /短视频|数字化|创意|应用/.test(title),
      participantsCount: null,
      tags: inferTags(title, ['高校小赛', '小比赛', '大学生竞赛网']),
      summary: `${title} — 面向高校学生的垂直科技/数字化小赛，点击查看报名时间与简章。`,
      coverUrl: '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  return items.slice(0, 25);
}
