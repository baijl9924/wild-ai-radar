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
  id: 'tianchi',
  name: '阿里云天池',
  url: 'https://tianchi.aliyun.com/competition/gameList/activeList',
  category: '国内大厂与开源平台',
};

// Known metadata fallback for Tianchi's low-code SSR banner IDs when Tianchi serves generic <meta> tags
const KNOWN_TIANCHI_HINTS = {
  '532536': {
    title: '2026 Qoder 高校创造力大赛',
    organizer: 'Qoder × NVIDIA × 阿里云天池',
    deadline: '2026-11-30T18:00:00+08:00',
    dateText: '2026-10-29 ~ 2026-11-30 18:00（报名）',
    prizeText: '总奖金池 ¥88,500 + 实习内推 + Qoder 年费会员',
    prizeAmountCny: 88500,
    summary: '面向全国在校大学生，不限专业，含 StudyHack / LifeHack / Hack4Good 技术向善三赛道，使用 Qoder 部署可公开访问应用。',
    tags: ['Vibe Coding', 'AI向善', '高校友好', '阿里云天池'],
  },
  '532514': {
    title: 'OpenLET 具身智能挑战赛',
    organizer: '乐聚智能 × 北京通研院 × 阿里云天池',
    deadline: '2026-12-31T23:59:59+08:00',
    dateText: '进行中 ~ 2026-12-31',
    prizeText: '总奖金池 ¥500,000',
    prizeAmountCny: 500000,
    summary: '基于「夸父」人形机器人开源数据集与仿真/真机环境进行工业操作任务算法打榜与方案优化。',
    tags: ['硬件/具身', '算法打榜', '阿里云天池'],
  },
  '532511': {
    title: '知乎知学堂大模型挑战赛：复杂表格识别与内容理解',
    organizer: '知乎知学堂 × 阿里云天池',
    deadline: '2026-12-31T23:59:59+08:00',
    dateText: '进行中 ~ 2026-12-31',
    prizeText: '总奖金池 ¥20,000',
    prizeAmountCny: 20000,
    summary: '面向图片和 PDF 文件中的复杂表格识别、结构恢复、内容提取与推理计算挑战。',
    tags: ['大模型应用', '文档理解', '阿里云天池'],
  },
};

export async function scrapeTianchi() {
  const res = await fetchWithTimeout(SOURCE_META.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const ids = new Map();
  $('a[href*="/competition/entrance/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const m = href.match(/\/competition\/entrance\/(\d+)/);
    if (!m) return;
    const raceId = m[1];
    if (ids.has(raceId)) return;
    const cover = $(el).find('img').attr('src') || '';
    const altTitle = cleanText($(el).find('img').attr('alt') || $(el).text());
    ids.set(raceId, { raceId, cover, altTitle });
  });

  const items = [];
  for (const [raceId, info] of ids.entries()) {
    const url = `https://tianchi.aliyun.com/competition/entrance/${raceId}`;
    const hint = KNOWN_TIANCHI_HINTS[raceId];

    // If Tianchi adds a brand-new featured banner ID we haven't seen, still surface it cleanly!
    const title = hint?.title || info.altTitle || `阿里云天池热门赛事 #${raceId}`;
    const summary = hint?.summary || '阿里云天池当前首页推荐进行中赛事，点击前往官网查看最新赛题与奖金。';
    const prizeText = hint?.prizeText || '奖金池详见天池赛题页';
    const prizeAmountCny = hint?.prizeAmountCny || estimatePrizeCny(`${title} ${prizeText}`);
    const fullText = `${title} ${summary} ${prizeText}`;

    items.push({
      id: stableId('tc', `tianchi-${raceId}`),
      title,
      url,
      organizer: hint?.organizer || '阿里云天池生态',
      region: 'domestic',
      format: 'online',
      location: '线上（阿里云天池）',
      startDate: null,
      deadline: hint?.deadline || null,
      dateText: hint?.dateText || '进行中（天池首页推荐）',
      prizeText,
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /奖金|元/.test(prizeText),
      hasResourceSupport: detectResourceSupport(fullText) || true,
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, hint?.tags || ['阿里云天池', 'AI赛事']),
      summary,
      coverUrl: info.cover || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  }

  return items;
}
