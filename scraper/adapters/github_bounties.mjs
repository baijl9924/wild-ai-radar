import {
  cleanText,
  estimatePrizeCny,
  fetchWithTimeout,
  formatCnyApprox,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'github_bounties',
  name: 'GitHub 小赏金',
  url: 'https://github.com/search?q=label%3Abounty+state%3Aopen+AI&type=issues',
  category: '海外开源 AI 小赏金任务',
};

const DOLLAR_RE = /\$\s?\d[\d,]*(?:\.\d+)?[kK]?|\b\d[\d,]*(?:\.\d+)?\s*(?:USD|USDC|USDT)\b/i;
const BOT_NOISE_RE = /(dependency dashboard|renovate|dependabot|register in ecosystem|answer the \d+ linked)/i;

export async function scrapeGithubBounties() {
  const queries = [
    'label:bounty+state:open+(AI+OR+LLM+OR+agent+OR+MCP)+is:issue',
    'label:bounty+state:open+(typescript+OR+python+OR+react+OR+cli+OR+web)+is:issue',
  ];

  const now = Date.now();
  const seen = new Set();
  const items = [];

  for (const q of queries) {
    const apiUrl = `https://api.github.com/search/issues?q=${q}&sort=updated&per_page=20`;
    const res = await fetchWithTimeout(apiUrl, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) continue;
    const json = await res.json();

    for (const it of json?.items || []) {
      if (seen.has(it.id)) continue;
      seen.add(it.id);

      const title = cleanText(it.title);
      if (!title || BOT_NOISE_RE.test(title)) continue;

      const updatedTs = Date.parse(it.updated_at || '');
      const createdTs = Date.parse(it.created_at || '');
      if (updatedTs && now - updatedTs > 45 * 86400 * 1000) continue;
      // Skip spam-flooded bounties (e.g. 2000+ comments) and stale zombie bounties
      const comments = typeof it.comments === 'number' ? it.comments : 0;
      if (comments > 60) continue;
      if (createdTs && now - createdTs > 120 * 86400 * 1000 && comments >= 15) continue;

      const labels = (it.labels || []).map((l) => cleanText(l.name)).filter(Boolean);
      const labelStr = labels.join(' ');
      const prizeHay = `${title} ${labelStr}`;

      const dollarMatch = prizeHay.match(DOLLAR_RE);
      if (!dollarMatch) continue;

      const prizeAmountCny = estimatePrizeCny(dollarMatch[0]);
      if (prizeAmountCny < 200) continue;

      const repo = it.repository_url ? it.repository_url.split('/repos/')[1] : 'GitHub Open Source';
      const bodyBrief = cleanText((it.body || '').replace(/[#*`>\[\]()]/g, ' ')).slice(0, 150);
      const prizeText = `${dollarMatch[0].trim()}（${formatCnyApprox(prizeAmountCny)}）`;
      const fullText = `${title} ${repo} ${labelStr} ${bodyBrief}`;

      items.push({
        id: stableId('ghb', `gh-issue-${it.id}`),
        title: `[${repo}] ${title}`,
        url: it.html_url,
        organizer: `GitHub · ${repo}`,
        region: 'overseas',
        format: 'online',
        location: 'Global Online (GitHub Issue PR)',
        startDate: it.created_at || null,
        deadline: null,
        dateText: `更新于 ${String(it.updated_at || '').slice(0, 10)} · 开放认领`,
        prizeText,
        prizeAmountCny,
        hasCashPrize: true,
        hasResourceSupport: false,
        noCodeFriendly: false,
        participantsCount: typeof it.comments === 'number' ? it.comments : null,
        tags: inferTags(fullText, ['开源赏金', '小比赛', 'GitHub']),
        summary: bodyBrief || `提交 PR 解决该开源 Issue 即可领取 ${dollarMatch[0].trim()} 赏金，当前仅 ${it.comments || 0} 条评论。`,
        coverUrl: '',
        sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: it.html_url }],
        isManual: false,
      });
    }
  }

  items.sort((a, b) => (a.participantsCount ?? 999) - (b.participantsCount ?? 999));
  return items.slice(0, 16);
}
