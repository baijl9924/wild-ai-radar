import {
  cleanText,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  formatCnyApprox,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'taikai',
  name: 'TAIKAI',
  url: 'https://taikai.network/hackathons',
  category: '海外 / 欧洲 AI 黑客松',
};

export async function scrapeTaikai() {
  const res = await fetchWithTimeout('https://api.taikai.network/api/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `{
        challenges(page: 1, orderBy: { id: desc }) {
          id
          name
          slug
          prize
          shortDescription
          isClosed
          organization {
            name
            slug
          }
        }
      }`,
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const list = json?.data?.challenges || [];

  const items = [];
  for (const c of list) {
    if (c.isClosed) continue;
    const title = cleanText(c.name);
    if (!title) continue;

    const orgSlug = c.organization?.slug || 'taikai';
    const url = `https://taikai.network/${orgSlug}/hackathons/${c.slug}`;
    const orgName = cleanText(c.organization?.name || 'TAIKAI Organizer');
    const desc = cleanText(c.shortDescription || '');
    const prizeRaw = cleanText(String(c.prize || ''));
    const prizeAmountCny = estimatePrizeCny(prizeRaw) || (Number(c.prize) > 0 ? Math.round(Number(c.prize) * 7.2) : 0);
    const prizeText = prizeRaw
      ? `${prizeRaw}${prizeAmountCny > 0 ? `（${formatCnyApprox(prizeAmountCny)}）` : ''}`
      : '美元 / 欧元奖金池（见 TAIKAI 详情）';

    const fullText = `${title} ${desc} ${orgName} ${prizeRaw}`;

    items.push({
      id: stableId('tk', `taikai-${c.id}`),
      title,
      url,
      organizer: orgName,
      region: 'overseas',
      format: 'online',
      location: 'Europe / Global Online (TAIKAI)',
      startDate: null,
      deadline: null,
      dateText: 'Open on TAIKAI',
      prizeText,
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /\$|€|usd|eur|usdc/i.test(prizeRaw),
      hasResourceSupport: detectResourceSupport(fullText) || true,
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, ['TAIKAI', '海外美元', '黑客松']),
      summary: desc.slice(0, 220) || `${orgName} 发起的海外黑客松，国内极少曝光。`,
      coverUrl: '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  }

  return items.slice(0, 14);
}
