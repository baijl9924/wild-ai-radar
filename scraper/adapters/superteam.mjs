import {
  cleanText,
  detectNoCodeFriendly,
  fetchWithTimeout,
  formatCnyApprox,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'superteam',
  name: 'Superteam Earn',
  url: 'https://earn.superteam.fun/bounties/',
  category: '海外美元赏金 / AI Agent 任务',
};

const BUILD_OR_HIGH_RE = /build|hackathon|challenge|ai|agent|app|sdk|tool|dev|code|video|animation|game|design|mcp|bot|prototype|research/i;
const SPAM_THREAD_RE = /\b(x thread|tweet|retweet|meme|raffle|ticket hunt)\b/i;

const TOKEN_USD = {
  USDC: 1,
  USDT: 1,
  USD: 1,
  PYUSD: 1,
  DAI: 1,
  SOL: 180,
};

export async function scrapeSuperteam() {
  const apiUrl = 'https://earn.superteam.fun/api/listings/?take=60&type=bounties&status=open';
  const res = await fetchWithTimeout(apiUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list)) return [];

  const now = Date.now();
  const items = [];

  for (const b of list) {
    if (b.status !== 'OPEN' || b.isWinnersAnnounced) continue;
    const title = cleanText(b.title);
    if (!title || SPAM_THREAD_RE.test(title)) continue;

    const deadlineIso = b.deadline || null;
    if (deadlineIso && Date.parse(deadlineIso) < now) continue;

    const token = String(b.token || 'USDC').toUpperCase();
    const rawAmt = Number(b.rewardAmount || 0);
    const usdEst = rawAmt * (TOKEN_USD[token] || 1);
    // Include accessible small bounties ($50+) while still filtering out zero-value or spam tasks
    if (usdEst < 50) continue;
    if (usdEst < 150 && !BUILD_OR_HIGH_RE.test(title) && !/challenge|bounty|create|earn|race|update/i.test(title)) continue;

    const prizeAmountCny = Math.round(usdEst * 7.2);
    const url = `https://earn.superteam.fun/listings/bounty/${b.slug}`;
    const sponsor = cleanText(b.sponsor?.name || 'Superteam Sponsor');
    const submissions = typeof b._count?.Submission === 'number' ? b._count.Submission : null;
    const agentAllowed = b.agentAccess && b.agentAccess !== 'HUMAN_ONLY';

    const prizeText = `${rawAmt.toLocaleString()} ${token}（${formatCnyApprox(prizeAmountCny)}）`;
    const summary = `主办：${sponsor} · 线上直结美元赏金${submissions != null ? ` · 当前仅 ${submissions} 份提交` : ''}${agentAllowed ? ' · 允许 AI Agent 参与' : ''}`;
    const fullText = `${title} ${summary} ${prizeText}`;

    items.push({
      id: stableId('st', `superteam-${b.id}`),
      title,
      url,
      organizer: sponsor,
      region: 'overseas',
      format: 'online',
      location: 'Global Online (Escrow USD)',
      startDate: null,
      deadline: deadlineIso,
      dateText: deadlineIso ? `截止 ${deadlineIso.slice(0, 10)}` : 'Open Bounty',
      prizeText,
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0,
      hasResourceSupport: false,
      noCodeFriendly: detectNoCodeFriendly(fullText) || /writing|video|animation|design|content|race|update/i.test(title),
      participantsCount: submissions,
      tags: inferTags(fullText, [
        '美元赏金',
        submissions != null && submissions <= 20 ? '低竞争' : '',
        usdEst <= 1200 ? '小比赛' : '开源/独立开发',
        agentAllowed ? 'Agent可参与' : 'Superteam',
      ].filter(Boolean)),
      summary: summary.slice(0, 220),
      coverUrl: b.sponsor?.logo || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
      nicheBoost: submissions != null && submissions <= 15 ? 24 : 10,
    });
  }

  // Sort by lowest submission count first so ultra-low-competition USDC bounties are never truncated
  items.sort((a, b) => (a.participantsCount ?? 9999) - (b.participantsCount ?? 9999));
  return items.slice(0, 25);
}
