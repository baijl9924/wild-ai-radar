import { scrapeHackerTrip, SOURCE_META as HACKERTRIP_META } from './adapters/hackertrip.mjs';
import { scrapeModelScope, SOURCE_META as MODELSCOPE_META } from './adapters/modelscope.mjs';
import { auditDevpostPrizePage, scrapeDevpost, SOURCE_META as DEVPOST_META } from './adapters/devpost.mjs';
import { scrapeAiTop100, SOURCE_META as AITOP100_META } from './adapters/aitop100.mjs';
import { scrapeAiBetas, SOURCE_META as AIBETAS_META } from './adapters/aibetas.mjs';
import { scrapeLianpu, SOURCE_META as LIANPU_META } from './adapters/lianpu.mjs';
import { scrapeWaytoAGI, SOURCE_META as WAYTOAGI_META } from './adapters/waytoagi.mjs';
import { scrapeJuejin, SOURCE_META as JUEJIN_META } from './adapters/juejin.mjs';
import { scrapeLablab, SOURCE_META as LABLAB_META } from './adapters/lablab.mjs';
import { scrapeTianchi, SOURCE_META as TIANCHI_META } from './adapters/tianchi.mjs';
import { scrapeHuodongxing, SOURCE_META as HUODONGXING_META } from './adapters/huodongxing.mjs';
import { scrapeBhuntr, SOURCE_META as BHUNTR_META } from './adapters/bhuntr.mjs';
import { scrapeDataFountain, SOURCE_META as DATAFOUNTAIN_META } from './adapters/datafountain.mjs';
import { scrapeTencentComp, SOURCE_META as TENCENT_META } from './adapters/tencent.mjs';
import { scrapeMlh, SOURCE_META as MLH_META } from './adapters/mlh.mjs';
import { scrapeHackQuest, SOURCE_META as HACKQUEST_META } from './adapters/hackquest.mjs';
import { scrapeSuperteam, SOURCE_META as SUPERTEAM_META } from './adapters/superteam.mjs';
import { scrapeV2ex, SOURCE_META as V2EX_META } from './adapters/v2ex.mjs';
import { scrapeDevto, SOURCE_META as DEVTO_META } from './adapters/devto.mjs';
import { scrapeHackerNews, SOURCE_META as HACKERNEWS_META } from './adapters/hackernews.mjs';
import { scrapeZcool, SOURCE_META as ZCOOL_META } from './adapters/zcool.mjs';
import { scrapeGithubBounties, SOURCE_META as GITHUB_BOUNTIES_META } from './adapters/github_bounties.mjs';
import { scrapeNewUnivs, SOURCE_META as NEWUNIVS_META } from './adapters/newunivs.mjs';
import { scrapeDrivenData, SOURCE_META as DRIVENDATA_META } from './adapters/drivendata.mjs';
import { scrape52Jingsai, SOURCE_META as JINGSAI52_META } from './adapters/jingsai52.mjs';
import { scrape1zj, SOURCE_META as ZHENGJI1ZJ_META } from './adapters/zhengji1zj.mjs';
import { scrapeHackerEarth, SOURCE_META as HACKEREARTH_META } from './adapters/hackerearth.mjs';
import { scrapeTaikai, SOURCE_META as TAIKAI_META } from './adapters/taikai.mjs';
import { scrapeShejijingsai, SOURCE_META as SHEJIJINGSAI_META } from './adapters/shejijingsai.mjs';
import { scrapeQbitai, SOURCE_META as QBITAI_META } from './adapters/qbitai.mjs';
import { scrapeAiContest, SOURCE_META as AICONTEST_META } from './adapters/aicontest.mjs';
import { scrapeYe4wzp, SOURCE_META as YE4WZP_META } from './adapters/ye4wzp.mjs';
import { scrapeHowfun, SOURCE_META as HOWFUN_META } from './adapters/howfun.mjs';
import { scrapeAivsLive, SOURCE_META as AIVS_LIVE_META } from './adapters/aivs_live.mjs';
import { scrapeAtomGit, SOURCE_META as ATOMGIT_META } from './adapters/atomgit.mjs';
import { scrapeAgentDeadlines, SOURCE_META as AGENTDEADLINES_META } from './adapters/agentdeadlines.mjs';
import { scrapeGtmHackathons, SOURCE_META as GTMHACKATHONS_META } from './adapters/gtmhackathons.mjs';
import { scrapeStarfieldLabs, SOURCE_META as STARFIELDLABS_META } from './adapters/starfieldlabs.mjs';
import { scrapeSaikr, SOURCE_META as SAIKR_META } from './adapters/saikr.mjs';
import {
  cleanText,
  computeNicheScore,
  detectFormat,
  detectNoCodeFriendly,
  detectResourceSupport,
  estimatePrizeCny,
  fetchWithTimeout,
  inferTags,
  normalizeUrl,
  stableId,
  titleSimilarity,
} from './utils.mjs';

export const ADAPTERS = [
  { meta: AIBETAS_META, run: scrapeAiBetas },
  { meta: AITOP100_META, run: scrapeAiTop100 },
  { meta: ZCOOL_META, run: scrapeZcool },
  { meta: SHEJIJINGSAI_META, run: scrapeShejijingsai },
  { meta: HACKERTRIP_META, run: scrapeHackerTrip },
  { meta: HUODONGXING_META, run: scrapeHuodongxing },
  { meta: LIANPU_META, run: scrapeLianpu },
  { meta: BHUNTR_META, run: scrapeBhuntr },
  { meta: JINGSAI52_META, run: scrape52Jingsai },
  { meta: ZHENGJI1ZJ_META, run: scrape1zj },
  { meta: NEWUNIVS_META, run: scrapeNewUnivs },
  { meta: WAYTOAGI_META, run: scrapeWaytoAGI },
  { meta: QBITAI_META, run: scrapeQbitai },
  { meta: MODELSCOPE_META, run: scrapeModelScope },
  { meta: TIANCHI_META, run: scrapeTianchi },
  { meta: DATAFOUNTAIN_META, run: scrapeDataFountain },
  { meta: TENCENT_META, run: scrapeTencentComp },
  { meta: JUEJIN_META, run: scrapeJuejin },
  { meta: V2EX_META, run: scrapeV2ex },
  { meta: DEVPOST_META, run: scrapeDevpost },
  { meta: DRIVENDATA_META, run: scrapeDrivenData },
  { meta: HACKEREARTH_META, run: scrapeHackerEarth },
  { meta: TAIKAI_META, run: scrapeTaikai },
  { meta: LABLAB_META, run: scrapeLablab },
  { meta: DEVTO_META, run: scrapeDevto },
  { meta: HACKERNEWS_META, run: scrapeHackerNews },
  { meta: GITHUB_BOUNTIES_META, run: scrapeGithubBounties },
  { meta: HACKQUEST_META, run: scrapeHackQuest },
  { meta: MLH_META, run: scrapeMlh },
  { meta: SUPERTEAM_META, run: scrapeSuperteam },
  { meta: AICONTEST_META, run: scrapeAiContest },
  { meta: YE4WZP_META, run: scrapeYe4wzp },
  { meta: HOWFUN_META, run: scrapeHowfun },
  { meta: AIVS_LIVE_META, run: scrapeAivsLive },
  { meta: ATOMGIT_META, run: scrapeAtomGit },
  { meta: AGENTDEADLINES_META, run: scrapeAgentDeadlines },
  { meta: GTMHACKATHONS_META, run: scrapeGtmHackathons },
  { meta: STARFIELDLABS_META, run: scrapeStarfieldLabs },
  { meta: SAIKR_META, run: scrapeSaikr },
];

const GENERIC_URL_PATH_RE = /^\/?(competitions|events|aigc_events|hackathons|activity|vs)?$/i;

function isGenericIndexUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.search) return false;
    return GENERIC_URL_PATH_RE.test(u.pathname);
  } catch {
    return false;
  }
}

function mergeItem(existing, incoming) {
  const mergedSources = [...existing.sources];
  for (const s of incoming.sources) {
    if (!mergedSources.some((x) => x.id === s.id)) {
      mergedSources.push(s);
    }
  }

  // Prefer higher-detail fields, while preserving verified fake-cash audits
  const isFakeCash = Boolean(existing.isFakeCash || incoming.isFakeCash);
  const pickPrizeText = isFakeCash
    ? (existing.isFakeCash ? existing.prizeText : incoming.prizeText)
    : incoming.prizeAmountCny > existing.prizeAmountCny ||
        (existing.prizeText.includes('见') && !incoming.prizeText.includes('见'))
      ? incoming.prizeText
      : existing.prizeText;

  const pickDeadline = (() => {
    if (!existing.deadline) return incoming.deadline;
    if (!incoming.deadline) return existing.deadline;
    return existing.deadline;
  })();

  const tags = [...new Set([...(existing.tags || []), ...(incoming.tags || [])])].slice(0, 7);

  return {
    ...existing,
    title: existing.isManual ? existing.title : incoming.title.length > existing.title.length && existing.title.length < 18 ? incoming.title : existing.title,
    url: existing.isManual ? existing.url : existing.url,
    organizer:
      existing.organizer.includes('收录') && !incoming.organizer.includes('收录')
        ? incoming.organizer
        : existing.organizer,
    location: existing.location === '见详情页' || !existing.location ? incoming.location : existing.location,
    startDate: existing.startDate || incoming.startDate,
    deadline: pickDeadline,
    dateText: existing.dateText.includes('见') && !incoming.dateText.includes('见') ? incoming.dateText : existing.dateText,
    prizeText: pickPrizeText,
    prizeAmountCny: isFakeCash ? 0 : Math.max(existing.prizeAmountCny || 0, incoming.prizeAmountCny || 0),
    hasCashPrize: isFakeCash ? false : Boolean(existing.hasCashPrize || incoming.hasCashPrize),
    isFakeCash,
    hasResourceSupport: Boolean(existing.hasResourceSupport || incoming.hasResourceSupport),
    noCodeFriendly: Boolean(existing.noCodeFriendly || incoming.noCodeFriendly),
    participantsCount:
      existing.participantsCount != null && incoming.participantsCount != null
        ? Math.max(existing.participantsCount, incoming.participantsCount)
        : existing.participantsCount ?? incoming.participantsCount,
    tags,
    summary: isFakeCash
      ? (existing.isFakeCash ? existing.summary : incoming.summary)
      : incoming.summary.length > existing.summary.length
        ? incoming.summary
        : existing.summary,
    coverUrl: existing.coverUrl || incoming.coverUrl,
    sources: mergedSources,
    isManual: Boolean(existing.isManual || incoming.isManual),
    nicheBoost: Math.max(existing.nicheBoost || 0, incoming.nicheBoost || 0),
  };
}

export function normalizeManualItem(raw, nowIso) {
  const title = cleanText(raw.title || '未命名野生比赛');
  const url = cleanText(raw.url || '');
  const summary = cleanText(raw.summary || '');
  const prizeText = cleanText(raw.prizeText || '见详情页');
  const fullText = `${title} ${summary} ${prizeText} ${raw.location || ''} ${raw.organizer || ''}`;
  const prizeAmountCny =
    typeof raw.prizeAmountCny === 'number' && raw.prizeAmountCny > 0
      ? raw.prizeAmountCny
      : estimatePrizeCny(prizeText);

  return {
    id: raw.id || stableId('manual', `${url}|${title}`),
    title,
    url,
    organizer: cleanText(raw.organizer) || '社区 / 人工投递',
    region: raw.region === 'overseas' ? 'overseas' : 'domestic',
    format: raw.format || detectFormat(fullText),
    location: cleanText(raw.location) || '线上',
    startDate: raw.startDate || null,
    deadline: raw.deadline || null,
    dateText: cleanText(raw.dateText) || (raw.deadline ? `截止 ${String(raw.deadline).slice(0, 10)}` : '近期开放'),
    prizeText,
    prizeAmountCny,
    hasCashPrize: typeof raw.hasCashPrize === 'boolean' ? raw.hasCashPrize : prizeAmountCny > 0 || /现金|奖金|万元|美元|\$/.test(prizeText),
    hasResourceSupport: typeof raw.hasResourceSupport === 'boolean' ? raw.hasResourceSupport : detectResourceSupport(fullText),
    noCodeFriendly: typeof raw.noCodeFriendly === 'boolean' ? raw.noCodeFriendly : detectNoCodeFriendly(fullText),
    participantsCount: typeof raw.participantsCount === 'number' ? raw.participantsCount : null,
    tags: inferTags(fullText, Array.isArray(raw.tags) ? raw.tags : ['手动收录']),
    summary: summary || title,
    coverUrl: cleanText(raw.coverUrl || ''),
    sources: [{ id: raw.sourceId || 'manual', name: raw.sourceName || '手动收录', url }],
    isManual: true,
    nicheBoost: typeof raw.nicheBoost === 'number' ? raw.nicheBoost : 18,
    firstSeenAt: raw.addedAt || nowIso,
    lastSeenAt: nowIso,
  };
}

export async function runAllScrapers({ previousEvents = [], manualSubmissions = [], onlySourceIds = null } = {}) {
  const startedAt = Date.now();
  const nowIso = new Date().toISOString();

  // Build lookup of previous firstSeenAt by normalized URL and title
  const prevByUrl = new Map();
  const prevById = new Map();
  const prevList = Array.isArray(previousEvents) ? previousEvents : [];
  for (const ev of prevList) {
    if (ev.id) prevById.set(ev.id, ev);
    if (ev.url) prevByUrl.set(normalizeUrl(ev.url), ev);
  }

  const selectedAdapters = Array.isArray(onlySourceIds) && onlySourceIds.length
    ? ADAPTERS.filter((a) => onlySourceIds.includes(a.meta.id))
    : ADAPTERS;

  const sourceStats = [];
  const rawCollected = [];

  await Promise.all(
    selectedAdapters.map(async ({ meta, run }) => {
      const t0 = Date.now();
      try {
        const list = await run();
        const safeList = Array.isArray(list) ? list : [];
        rawCollected.push(...safeList);
        sourceStats.push({
          id: meta.id,
          name: meta.name,
          url: meta.url,
          category: meta.category,
          status: safeList.length > 0 ? 'ok' : 'empty',
          count: safeList.length,
          latencyMs: Date.now() - t0,
          error: null,
          checkedAt: nowIso,
        });
      } catch (err) {
        sourceStats.push({
          id: meta.id,
          name: meta.name,
          url: meta.url,
          category: meta.category,
          status: 'error',
          count: 0,
          latencyMs: Date.now() - t0,
          error: err?.message || String(err),
          checkedAt: nowIso,
        });
      }
    }),
  );

  // Add manual submissions first so curated metadata anchors merges
  const manualItems = (manualSubmissions || []).map((m) => normalizeManualItem(m, nowIso));
  sourceStats.push({
    id: 'manual',
    name: '手动收录',
    url: '',
    category: '人工投递 / 腾讯文档 / 公众号',
    status: 'ok',
    count: manualItems.length,
    latencyMs: 0,
    error: null,
    checkedAt: nowIso,
  });

  // Deduplicate & merge
  const merged = [];
  const allCandidates = [...manualItems, ...rawCollected];
  let dedupedCount = 0;

  for (const item of allCandidates) {
    if (!item?.title || !item?.url) continue;
    const normUrl = normalizeUrl(item.url);
    const genericUrl = isGenericIndexUrl(normUrl);

    let matchIdx = genericUrl
      ? -1
      : merged.findIndex((m) => !isGenericIndexUrl(normalizeUrl(m.url)) && normalizeUrl(m.url) === normUrl);
    if (matchIdx === -1) {
      matchIdx = merged.findIndex((m) => titleSimilarity(m.title, item.title) >= 0.72);
    }

    if (matchIdx > -1) {
      merged[matchIdx] = mergeItem(merged[matchIdx], item);
      dedupedCount++;
    } else {
      merged.push({ ...item });
    }
  }

  // Post-merge Devpost prize-page audit: catches fake-cash / credit traps (e.g. FrostByte, BurHacks, checkpoint 1) regardless of which aggregator discovered them
  const devpostAuditTargets = merged
    .map((ev, idx) => ({ ev, idx }))
    .filter(
      ({ ev }) =>
        /\.devpost\.com\b/i.test(ev.url || '') &&
        ev.hasCashPrize &&
        (ev.prizeAmountCny || 0) >= 3000 &&
        (ev.participantsCount == null || ev.participantsCount <= 450) &&
        (!ev.deadline || Date.parse(ev.deadline) >= Date.now()),
    )
    .sort((a, b) => (a.ev.participantsCount ?? 500) - (b.ev.participantsCount ?? 500))
    .slice(0, 30);

  if (devpostAuditTargets.length > 0) {
    const audited = await Promise.all(devpostAuditTargets.map(({ ev }) => auditDevpostPrizePage(ev)));
    devpostAuditTargets.forEach(({ idx }, i) => {
      merged[idx] = audited[i];
    });
  }

  // Enrich with nicheScore, firstSeenAt, lastSeenAt
  let newlyDiscoveredCount = 0;
  const finalEvents = merged.map((ev) => {
    const prev =
      prevById.get(ev.id) ||
      prevByUrl.get(normalizeUrl(ev.url)) ||
      prevList.find((p) => titleSimilarity(p.title, ev.title) >= 0.78);

    const firstSeenAt = prev?.firstSeenAt || ev.firstSeenAt || nowIso;
    if (!prev && prevList.length > 0) newlyDiscoveredCount++;

    const { nicheScore, nicheReasons } = computeNicheScore(ev);
    const { nicheBoost, isFakeCash, ...cleanEv } = ev;

    return {
      ...cleanEv,
      nicheScore,
      nicheReasons,
      firstSeenAt,
      lastSeenAt: nowIso,
    };
  });

  // Sort: active upcoming deadlines first, then highest nicheScore
  const nowMs = Date.now();
  finalEvents.sort((a, b) => {
    const aMs = a.deadline ? Date.parse(a.deadline) : Infinity;
    const bMs = b.deadline ? Date.parse(b.deadline) : Infinity;
    const aExpired = aMs < nowMs;
    const bExpired = bMs < nowMs;
    if (aExpired !== bExpired) return aExpired ? 1 : -1;
    if (aMs !== bMs) return aMs - bMs;
    return b.nicheScore - a.nicheScore;
  });

  return {
    generatedAt: nowIso,
    durationMs: Date.now() - startedAt,
    stats: {
      total: finalEvents.length,
      rawTotal: allCandidates.length,
      dedupedCount,
      newlyDiscoveredCount,
      sourcesOk: sourceStats.filter((s) => s.status === 'ok').length,
      sourcesTotal: sourceStats.length,
    },
    sources: sourceStats,
    events: finalEvents,
  };
}

export async function inspectUrlMetadata(targetUrl) {
  const url = cleanText(targetUrl);
  if (!/^https?:\/\/.+/i.test(url)) {
    throw new Error('请输入有效的 http:// 或 https:// 链接');
  }
  const res = await fetchWithTimeout(url, {}, 8000);
  const html = await res.text();
  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const descMatch =
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
  const imgMatch =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);

  const rawTitle = cleanText((titleMatch?.[1] || '').replace(/\s*[-_|–—]\s*(腾讯文档|飞书云文档|微信公众平台).*$/, ''));
  const rawDesc = cleanText(descMatch?.[1] || '');
  const fullText = `${rawTitle} ${rawDesc}`;

  const host = new URL(url).hostname;
  const isOverseas = !/\.(cn|com\.cn)$|qq\.com|feishu\.cn|weixin|aliyun|modelscope|hackertrip|juejin|zhihu|baidu|bytedance|tencent/i.test(host);

  return {
    title: rawTitle,
    summary: rawDesc.slice(0, 220),
    coverUrl: imgMatch?.[1] || '',
    region: isOverseas ? 'overseas' : 'domestic',
    format: detectFormat(fullText),
    noCodeFriendly: detectNoCodeFriendly(fullText),
    tags: inferTags(fullText, host.includes('docs.qq.com') ? ['腾讯文档'] : host.includes('feishu') ? ['飞书文档'] : []),
    note: rawTitle
      ? '已自动提取公开网页元数据，可按需微调截止时间和奖金。'
      : '目标页面可能需要登录或由前端动态渲染，请手动补充标题与详情。',
  };
}
