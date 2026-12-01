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
  id: '52jingsai',
  name: '我爱竞赛网',
  url: 'https://www.52jingsai.com/bisai/keji/',
  category: '国内高校 / 地方科技小赛',
};

const INCLUDE_RE = /AI|人工智能|互联网\+|数字|IP|创意|科技|软件|编程|算法|大数据|视频|短片|动画|设计|机器人|创客|黑客松|征集|技能/i;
const EXCLUDE_RE = /统考|办公技能证书|真题模拟|普通话|英语|词汇|宪法|教资|心理|书法|朗诵|红色足迹|美食/;

export async function scrape52Jingsai() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const html = new TextDecoder('gbk').decode(buf);
  const $ = cheerio.load(html);

  const seen = new Set();
  const items = [];

  $('a[href*="article-"]').each((_, el) => {
    const $a = $(el);
    const href = cleanText($a.attr('href') || '');
    const m = href.match(/article-(\d+)-1\.html/);
    if (!m) return;
    const url = `https://www.52jingsai.com/article-${m[1]}-1.html`;
    if (seen.has(url)) return;

    const title = cleanText($a.attr('title') || $a.text())
      .replace(/^关于举办/, '')
      .replace(/报名通知$/, '');
    if (!title || title.length < 7 || title.length > 65) return;
    if (!INCLUDE_RE.test(title) || EXCLUDE_RE.test(title)) return;
    if (/202[0-5]/.test(title) && !/202[6-7]/.test(title)) return;

    seen.add(url);
    const prizeAmountCny = estimatePrizeCny(title);

    items.push({
      id: stableId('j52', `52jingsai-${m[1]}`),
      title,
      url,
      organizer: '我爱竞赛网 · 科技频道',
      region: 'domestic',
      format: 'online',
      location: '全国线上（高校 / 地方征集）',
      startDate: null,
      deadline: null,
      dateText: '近期开放（见我爱竞赛网）',
      prizeText: prizeAmountCny > 0 ? `约 ¥${prizeAmountCny.toLocaleString()}` : '奖金 / 荣誉证书（见简章）',
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /有奖|奖金/.test(title),
      hasResourceSupport: detectResourceSupport(title),
      noCodeFriendly: detectNoCodeFriendly(title) || /IP|形象|创意|视频|设计|征集/.test(title),
      participantsCount: null,
      tags: inferTags(title, ['小比赛', '高校小赛', '我爱竞赛网']),
      summary: `${title} — 收录自我爱竞赛网科技频道，适合大学生与个人创作者低门槛参与。`,
      coverUrl: '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  });

  return items.slice(0, 12);
}
