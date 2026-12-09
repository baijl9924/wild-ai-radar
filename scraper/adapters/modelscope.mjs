import {
  cleanText,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  stableId,
} from '../utils.mjs';

export const SOURCE_META = {
  id: 'modelscope',
  name: '魔搭社区',
  url: 'https://modelscope.cn/brand/view/ModelScope',
  category: '国内大厂与开源平台',
};

function epochToIso(sec) {
  if (!sec || Number(sec) <= 0) return null;
  const ms = Number(sec) > 1e12 ? Number(sec) : Number(sec) * 1000;
  return new Date(ms).toISOString();
}

function fmtDate(iso) {
  if (!iso) return '';
  return iso.slice(0, 10);
}

export async function scrapeModelScope() {
  const apiUrl = 'https://modelscope.cn/api/v1/competitions?PageNumber=1&PageSize=35';
  const res = await fetchWithTimeout(apiUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const races = json?.Data?.Races || [];

  const now = Date.now();
  const items = [];

  for (const r of races) {
    const title = cleanText(r.Title);
    if (!title || /测试专用|组队【测试】/i.test(title)) continue;
    // Skip pure meetups unless they mention hackathon/competition
    if (r.Category === 'meetup' && !/黑客松|大赛|挑战赛|hackathon/i.test(title)) continue;

    const deadlineIso = epochToIso(r.RegistrationDeadline) || epochToIso(r.EndTime);
    const startIso = epochToIso(r.SignUpStart);

    // Filter out items clearly ended more than 7 days ago
    if (deadlineIso && Date.parse(deadlineIso) < now - 7 * 86400 * 1000) continue;
    if (r.Status === 3 && !deadlineIso) continue;

    const pageUrl = r.SignUpUrl && /^https?:\/\//.test(r.SignUpUrl)
      ? r.SignUpUrl
      : `https://modelscope.cn/competitions/${r.Id}`;

    const organizer = (r.OrganizerInfo || []).map((o) => o.Name).filter(Boolean).join(' × ') || '魔搭社区生态';
    const brief = cleanText(r.Brief);
    const bonusNum = Number(r.Bonus || 0);
    const bonusDesc = cleanText(r.BonusDesc && r.BonusDesc !== '0' ? r.BonusDesc : '');
    const prizeText = bonusDesc || (bonusNum > 0 ? `总奖金 ¥${bonusNum.toLocaleString()}` : '奖品/算力/生态扶持（见详情）');
    const prizeAmountCny = bonusNum > 0 ? bonusNum : estimatePrizeCny(`${bonusDesc} ${brief}`);
    const location = cleanText(r.EventLocation) || '线上';
    const format = detectFormat(`${location} ${brief}`);
    const dateText = startIso && deadlineIso
      ? `${fmtDate(startIso)} ~ ${fmtDate(deadlineIso)}`
      : deadlineIso
        ? `截止 ${fmtDate(deadlineIso)}`
        : '进行中（见官网）';

    const fullText = `${title} ${brief} ${prizeText} ${r.CategoryCn || ''} ${organizer}`;

    items.push({
      id: stableId('ms', `modelscope-${r.Id}`),
      title,
      url: pageUrl,
      organizer,
      region: 'domestic',
      format,
      location,
      startDate: startIso,
      deadline: deadlineIso,
      dateText,
      prizeText: prizeText.slice(0, 110),
      prizeAmountCny,
      hasCashPrize: prizeAmountCny > 0 || /现金|奖金|万元|元/.test(prizeText),
      hasResourceSupport: detectResourceSupport(fullText) || true,
      noCodeFriendly: detectNoCodeFriendly(fullText),
      participantsCount: typeof r.PlayerNum === 'number' && r.PlayerNum > 0 ? r.PlayerNum : null,
      tags: inferTags(fullText, [r.CategoryCn || 'AI赛事', '魔搭']),
      summary: brief.slice(0, 220) || title,
      coverUrl: r.ImageUrl || '',
      sources: [{ id: SOURCE_META.id, name: SOURCE_META.name, url: `https://modelscope.cn/competitions/${r.Id}` }],
      isManual: false,
    });
  }

  return items;
}
