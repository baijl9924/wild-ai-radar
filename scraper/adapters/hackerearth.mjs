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
  id: 'hackerearth',
  name: 'HackerEarth',
  url: 'https://www.hackerearth.com/challenges/hackathon/',
  category: '海外大厂 / 极客 AI 黑客松',
};

export async function scrapeHackerEarth() {
  const res = await fetchWithTimeout('https://www.hackerearth.com/chrome-extension/events/');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const list = json?.response || [];

  const now = Date.now();
  const items = [];

  for (const e of list) {
    if (e.status && !/ongoing|upcoming/i.test(e.status)) continue;
    const title = cleanText(e.title);
    const url = cleanText(e.url || e.subscribe);
    if (!title || !url) continue;

    const endIso = e.end_utc_tz ? new Date(e.end_utc_tz).toISOString() : null;
    const startIso = e.start_utc_tz ? new Date(e.start_utc_tz).toISOString() : null;
    if (endIso && Date.parse(endIso) < now - 86400 * 1000) continue;

    const desc = cleanText(e.description || '');
    const fullText = `${title} ${desc}`;
    const prizeAmountCny = estimatePrizeCny(fullText);

    items.push({
      id: stableId('he', url),
      title,
      url,
      organizer: 'HackerEarth Global',
      region: 'overseas',
      format: 'online',
      location: 'Global Online (HackerEarth)',
      startDate: startIso,
      deadline: endIso,
      dateText: e.date && e.end_date ? `${e.date} ~ ${e.end_date}` : endIso ? `截止 ${endIso.slice(0, 10)}` : 'Ongoing',
      prizeText: prizeAmountCny > 0 ? `约 ¥${prizeAmountCny.toLocaleString()}` : '美元现金奖 / 招聘直通（见 HackerEarth）',
      prizeAmountCny,
      hasCashPrize: true,
      hasResourceSupport: detectResourceSupport(fullText),
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: null,
      tags: inferTags(fullText, ['HackerEarth', '海外美元', '黑客松', e.college ? '高校友好' : ''].filter(Boolean)),
      summary: desc.slice(0, 220) || title,
      coverUrl: e.cover_image || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url }],
      isManual: false,
    });
  }

  return items;
}
