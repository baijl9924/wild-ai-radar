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
  id: 'v2ex',
  name: 'V2EX 论坛',
  url: 'https://www.v2ex.com/',
  category: '国内程序员论坛野生线索',
};

const CONTEST_TITLE_RE = /(黑客松|hackathon|大赛|挑战赛|竞赛|赏金赛|创作赛|buildathon)/i;
const ACTION_RE = /(报名|征集|开启|招募|奖池|奖金|万元|美金|美元|拿钱|送|赛道|邀请|火热|开源.*奖)/i;
const NOISE_TITLE_RE = /(招聘|求职|吐槽|复盘|总结|心得|踩坑|被.*做成|囤用户|囤奖状|拿了.*奖金|获奖名单|落幕|找工作|远程办公|面议)/i;

export async function scrapeV2ex() {
  const queries = ['黑客松 报名', 'AI 大赛 奖金', '黑客松 赏金'];
  const now = Date.now();
  const maxAgeMs = 45 * 86400 * 1000;
  const seen = new Set();
  const items = [];

  for (const q of queries) {
    const apiUrl = `https://www.sov2ex.com/api/search?q=${encodeURIComponent(q)}&sort=created&size=12`;
    const res = await fetchWithTimeout(apiUrl);
    if (!res.ok) continue;
    const json = await res.json();

    for (const hit of json?.hits || []) {
      const s = hit?._source;
      if (!s?.id || seen.has(s.id)) continue;
      seen.add(s.id);

      const title = cleanText(s.title);
      const content = cleanText(s.content || '');
      if (!title || NOISE_TITLE_RE.test(title)) continue;
      if (!CONTEST_TITLE_RE.test(title)) continue;
      if (!ACTION_RE.test(`${title} ${content.slice(0, 300)}`)) continue;

      const createdTs = Date.parse(s.created || '');
      if (!createdTs || now - createdTs > maxAgeMs) continue;

      const url = `https://www.v2ex.com/t/${s.id}`;
      const combined = `${title} ${content.slice(0, 600)}`;
      const { startDate, deadline } = parseDateRange(combined, '+08:00');
      if (deadline && Date.parse(deadline) < now - 2 * 86400 * 1000) continue;

      const prizeAmountCny = estimatePrizeCny(combined);
      const prizePhrase = combined.match(/(\d+(?:\.\d+)?\s*(?:万|W|w)?\s*(?:元|美元|美金)?\s*(?:总)?(?:奖金池|奖池|奖金))/);

      items.push({
        id: stableId('v2', `v2ex-${s.id}`),
        title,
        url,
        organizer: `V2EX 网友分享 (@${s.member || 'v2er'})`,
        region: /海外|美金|美元|\$|global/i.test(combined) ? 'overseas' : 'domestic',
        format: detectFormat(combined),
        location: detectFormat(combined) === 'online' ? '线上（见 V2EX 帖）' : '见 V2EX 原帖',
        startDate,
        deadline,
        dateText: deadline ? `截止 ${deadline.slice(0, 10)}` : `V2EX 发帖 ${String(s.created || '').slice(0, 10)}`,
        prizeText: prizePhrase
          ? cleanText(prizePhrase[1])
          : prizeAmountCny > 0
            ? `约 ¥${prizeAmountCny >= 10000 ? `${Math.round((prizeAmountCny / 10000) * 10) / 10}万` : prizeAmountCny.toLocaleString()}`
            : '奖金 / 赏金见 V2EX 帖子',
        prizeAmountCny,
        hasCashPrize: prizeAmountCny > 0 || /奖金|赏金|现金|拿钱/.test(combined),
        hasResourceSupport: detectResourceSupport(combined),
        noCodeFriendly: detectNoCodeFriendly(combined),
        participantsCount: typeof s.replies === 'number' ? s.replies : null,
        tags: inferTags(combined, ['V2EX论坛', '野生线索']),
        summary: content.slice(0, 200) || title,
        coverUrl: '',
        sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
        isManual: false,
      });
    }
  }

  return items.slice(0, 10);
}
