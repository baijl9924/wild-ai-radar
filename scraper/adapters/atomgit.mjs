import {
  cleanText,
  detectNoCodeFriendly,
  detectResourceSupport,
  fetchWithTimeout,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'atomgit',
  name: 'AtomGit 开源活动',
  url: 'https://atomgit.com/GitCode/madongsiji',
  category: '国内开源征稿/周赛/社区低竞争激励',
};

export async function scrapeAtomGit() {
  const items = [];
  const now = Date.now();

  // 1. Track AtomGit「码动四季·开源同行」with REAL-TIME current season submission count!
  try {
    const [readmeRes, issuesRes] = await Promise.all([
      fetchWithTimeout('https://raw.atomgit.com/GitCode/madongsiji/raw/main/README.md', {}, 10000),
      fetchWithTimeout(
        'https://api.gitcode.com/api/v5/repos/GitCode/madongsiji/issues?state=all&per_page=100',
        {},
        10000,
      ),
    ]);

    if (readmeRes.ok) {
      const readme = await readmeRes.text();
      const issues = issuesRes.ok ? await issuesRes.json() : [];
      const allIssues = Array.isArray(issues) ? issues : [];

      // Detect active season (Winter 2026-12-01 ~ 2027-02-19)
      const isWinter = /冬季征稿主题|2027\s*年开源规划/.test(readme);
      const seasonStart = isWinter ? '2026-11-30' : '2026-09-01';
      const seasonIssues = allIssues.filter(
        (i) => /冬/.test(String(i.title || '')) || String(i.created_at || '') >= seasonStart,
      );
      const seasonCount = isWinter ? seasonIssues.length : allIssues.length;
      const deadlineIso = isWinter ? '2027-02-19T23:59:59+08:00' : null;

      if (!deadlineIso || Date.parse(deadlineIso) >= now) {
        const url = 'https://atomgit.com/GitCode/madongsiji';
        items.push({
          id: stableId('ag', 'atomgit-madongsiji-winter-2026'),
          title: 'AtomGit「码动四季 · 开源同行」冬季征稿活动（开源年度复盘）',
          url,
          organizer: 'AtomGit / GitCode 官方社区',
          region: 'domestic',
          format: 'online',
          location: 'AtomGit 仓库提交 Issue 即可投稿（无等级限制）',
          startDate: '2026-12-01T00:00:00+08:00',
          deadline: deadlineIso,
          dateText: '2026-12-01 ~ 2027-02-19（季度+年度双评）',
          prizeText: '季度外设大奖（机械键盘/鼠标等）+ 平台积分/参与奖 + 官方首页推荐',
          prizeAmountCny: 1000,
          hasCashPrize: false,
          hasResourceSupport: true,
          noCodeFriendly: true,
          participantsCount: seasonCount,
          tags: inferTags('开源征稿 AtomGit 复盘 机械键盘 低竞争', ['小比赛', '开源征稿', '低竞争', 'AtomGit']),
          summary: `实测本季仓库目前仅 ${seasonCount} 条投稿 Issue（全年累计 ${allIssues.length} 条），≥800 字原创开源项目复盘/踩坑总结即可参与季度与年度双评选，竞争极低。`,
          coverUrl: '',
          sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
          isManual: false,
          nicheBoost: seasonCount <= 15 ? 24 : 14,
        });
      }
    }
  } catch {
    // non-fatal, continue to org scan
  }

  // 2. Scan AtomGit/GitCode org repos for newly updated community challenge/activity repos
  try {
    const orgRes = await fetchWithTimeout(
      'https://api.gitcode.com/api/v5/orgs/GitCode/repos?per_page=25&sort=updated',
      {},
      10000,
    );
    if (orgRes.ok) {
      const repos = await orgRes.json();
      if (Array.isArray(repos)) {
        for (const r of repos) {
          const name = cleanText(r.name || '');
          const desc = cleanText(r.description || '');
          if (!name || /madongsiji|码动四季/i.test(`${name} ${r.path || ''}`)) continue;
          const updTs = Date.parse(r.updated_at || '');
          // Only pick recently active activity/incentive repos updated within 60 days
          if (!updTs || now - updTs > 60 * 86400 * 1000) continue;
          if (!/大赛|挑战赛|征文|征稿|激励|创作季|成长计划|孵化|黑客松|赏金/i.test(`${name} ${desc}`)) continue;

          const url = cleanText(r.html_url || `https://atomgit.com/${r.full_name || ''}`);
          if (!/^https?:\/\//.test(url)) continue;

          items.push({
            id: stableId('ag', `atomgit-repo-${r.id || name}`),
            title: `AtomGit 活动 · ${name}`,
            url,
            organizer: 'AtomGit 官方社区',
            region: 'domestic',
            format: 'online',
            location: 'AtomGit 开源社区线上参与',
            startDate: r.created_at || null,
            deadline: null,
            dateText: `更新于 ${String(r.updated_at || '').slice(0, 10)}`,
            prizeText: '开源激励 / 实物礼品 / 流量扶持（见仓库说明）',
            prizeAmountCny: 0,
            hasCashPrize: /现金|奖金|京东卡/.test(desc),
            hasResourceSupport: detectResourceSupport(desc) || true,
            noCodeFriendly: detectNoCodeFriendly(desc),
            participantsCount: typeof r.open_issues_count === 'number' ? r.open_issues_count : null,
            tags: inferTags(`${name} ${desc}`, ['AtomGit', '小比赛', '开源赏金']),
            summary: (desc || `AtomGit 官方最新活跃社区激励仓库（当前 ${r.open_issues_count || 0} 条 Issue）。`).slice(0, 220),
            coverUrl: '',
            sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
            isManual: false,
            nicheBoost: 14,
          });
        }
      }
    }
  } catch {
    // non-fatal
  }

  return items;
}
