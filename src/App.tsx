import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bookmark,
  Cloud,
  Copy,
  Download,
  Flame,
  LayoutGrid,
  Moon,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Table2,
  X,
} from 'lucide-react';
import type { CompetitionEvent, RadarSnapshot, SortMode, ViewMode } from './types';
import {
  eventsToCsv,
  eventsToMarkdown,
  formatRelativeTime,
  getCountdown,
  isNewlyDiscovered,
} from './utils/format';
import { EventCard } from './components/EventCard';
import { EventTable } from './components/EventTable';
import { SourceMonitor } from './components/SourceMonitor';
import { SubmitModal } from './components/SubmitModal';
import { DeployModal } from './components/DeployModal';

const STARRED_KEY = 'wild_ai_radar_starred_v1';
const LOCAL_MANUAL_KEY = 'wild_ai_radar_local_manual_v1';

export default function App() {
  const [dark, setDark] = useState(true);
  const [snapshot, setSnapshot] = useState<RadarSnapshot | null>(null);
  const [localManuals, setLocalManuals] = useState<CompetitionEvent[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_MANUAL_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [starredIds, setStarredIds] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(STARRED_KEY) || '[]'));
    } catch {
      return new Set();
    }
  });

  const [apiOnline, setApiOnline] = useState(false);
  const [apiModeLabel, setApiModeLabel] = useState('静态快照模式');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Filter & view state
  const [search, setSearch] = useState('');
  const [onlyNew, setOnlyNew] = useState(false);
  const [onlySoon, setOnlySoon] = useState(false);
  const [onlyHighNiche, setOnlyHighNiche] = useState(false);
  const [onlySniper, setOnlySniper] = useState(false);
  const [onlySmall, setOnlySmall] = useState(false);
  const [excludeVideo, setExcludeVideo] = useState(false);
  const [onlyCash, setOnlyCash] = useState(false);
  const [onlyOnline, setOnlyOnline] = useState(false);
  const [onlyNoCode, setOnlyNoCode] = useState(false);
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [regionFilter, setRegionFilter] = useState<'all' | 'domestic' | 'overseas'>('all');
  const [selectedSource, setSelectedSource] = useState<string | null>(null);
  const [hideExpired, setHideExpired] = useState(true);
  const [sortMode, setSortMode] = useState<SortMode>('deadline');
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [showMonitor, setShowMonitor] = useState(false);
  const [showSubmit, setShowSubmit] = useState(false);
  const [showDeploy, setShowDeploy] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  };

  // Live countdown ticker (every 60s)
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  // Load initial data + check if live API (/api/health) exists
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      setLoading(true);
      try {
        const healthRes = await fetch('/api/health').catch(() => null);
        if (healthRes && healthRes.ok) {
          const h = await healthRes.json();
          if (!cancelled && h?.ok) {
            setApiOnline(true);
            setApiModeLabel(h.mode === 'cloudflare-worker' ? 'Cloudflare Worker 实时引擎' : '本地实时抓取引擎');
            const evRes = await fetch('/api/events');
            if (evRes.ok) {
              const data = (await evRes.json()) as RadarSnapshot;
              if (!cancelled) setSnapshot(data);
              return;
            }
          }
        }
        // Fallback to static snapshot (GitHub Pages / static preview)
        const staticRes = await fetch(`./data/events.json?t=${Date.now()}`);
        if (staticRes.ok) {
          const data = (await staticRes.json()) as RadarSnapshot;
          if (!cancelled) setSnapshot(data);
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleStar = (id: string) => {
    setStarredIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      localStorage.setItem(STARRED_KEY, JSON.stringify([...next]));
      return next;
    });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      if (apiOnline) {
        const res = await fetch('/api/refresh', { method: 'POST' });
        if (!res.ok) throw new Error(`抓取接口返回 HTTP ${res.status}`);
        const fresh = (await res.json()) as RadarSnapshot;
        setSnapshot(fresh);
        setNowMs(Date.now());
        showToast(
          `抓取完成！共 ${fresh.stats.total} 场（合并去重 ${fresh.stats.dedupedCount || 0} 条，新增 ${fresh.stats.newlyDiscoveredCount || 0} 条）`,
        );
      } else {
        const res = await fetch(`./data/events.json?t=${Date.now()}`);
        if (!res.ok) throw new Error('拉取最新快照失败');
        const fresh = (await res.json()) as RadarSnapshot;
        setSnapshot(fresh);
        setNowMs(Date.now());
        showToast('已拉取最新公网静态快照（如需立即远程重抓，可点击右上角「部署/定时」）');
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : '刷新失败');
    } finally {
      setRefreshing(false);
    }
  };

  const handleManualSubmitted = (ev: CompetitionEvent, persisted: 'api' | 'local') => {
    if (persisted === 'api') {
      setSnapshot((prev) => {
        if (!prev) return prev;
        const nextEvents = [ev, ...prev.events.filter((x) => x.url !== ev.url)];
        return {
          ...prev,
          generatedAt: new Date().toISOString(),
          stats: { ...prev.stats, total: nextEvents.length },
          events: nextEvents,
        };
      });
      showToast(`已收录「${ev.title}」并持久化到雷达库！`);
    } else {
      setLocalManuals((prev) => {
        const next = [ev, ...prev.filter((x) => x.url !== ev.url)];
        localStorage.setItem(LOCAL_MANUAL_KEY, JSON.stringify(next));
        return next;
      });
      showToast(`已收录「${ev.title}」到当前浏览器本地雷达！`);
    }
  };

  // Merge server/static snapshot with browser-only manual items
  const allEvents = useMemo(() => {
    const base = snapshot?.events || [];
    if (!localManuals.length) return base;
    const baseUrls = new Set(base.map((e) => e.url));
    const extras = localManuals.filter((m) => !baseUrls.has(m.url));
    return [...extras, ...base];
  }, [snapshot, localManuals]);

  // KPI metrics
  const kpis = useMemo(() => {
    let active = 0;
    let newly = 0;
    let soon = 0;
    let highNiche = 0;
    for (const e of allEvents) {
      const cd = getCountdown(e.deadline, nowMs);
      if (cd.urgency === 'expired') continue;
      active++;
      if (isNewlyDiscovered(e, nowMs, 72)) newly++;
      if (cd.urgency === 'critical' || cd.urgency === 'soon') soon++;
      if (e.nicheScore >= 75) highNiche++;
    }
    return { active, newly, soon, highNiche };
  }, [allEvents, nowMs]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allEvents.filter((e) => {
      const cd = getCountdown(e.deadline, nowMs);
      if (hideExpired && cd.urgency === 'expired') return false;
      if (onlyNew && !isNewlyDiscovered(e, nowMs, 72)) return false;
      if (onlySoon && !(cd.urgency === 'critical' || cd.urgency === 'soon')) return false;
      if (onlyHighNiche && e.nicheScore < 75) return false;
      if (onlySniper) {
        if (e.format === 'offline') return false;
        if (e.tags.some((t) => /仅代金券\/非现金|资格受限/.test(t))) return false;
        const lowCount = typeof e.participantsCount === 'number' && e.participantsCount > 0 && e.participantsCount <= 180;
        const sniperTag = e.tags.some((t) => /极低竞争|低竞争|美元赏金|开源征稿|达标激励/.test(t));
        if (!e.hasCashPrize && !e.tags.includes('开源征稿')) return false;
        if (!lowCount && !sniperTag) return false;
      }
      if (onlySmall) {
        const isSmallTag = e.tags.some((t) => /小比赛|开源赏金|美元赏金|高校小赛|beginner friendly|新手/i.test(t));
        const lowComp = typeof e.participantsCount === 'number' && e.participantsCount <= 150;
        const smallPrize = e.prizeAmountCny > 0 && e.prizeAmountCny <= 60000;
        if (!isSmallTag && !lowComp && !smallPrize) return false;
      }
      if (excludeVideo) {
        const titleAndTags = `${e.title} ${e.tags.join(' ')}`;
        const isVideoContest =
          /短片|短视频|漫剧|短剧|影视|视频|电影|微剧|影像|片场|春晚|摄影|配音|动画|film|movie|video\s*(challenge|battle|contest|bounty|generation)/i.test(
            titleAndTags,
          ) || /AI\s*短片|AIGC\s*漫剧|AI\s*视频创作|短视频征集|AI\s*漫剧/i.test(e.summary || '');
        if (isVideoContest) return false;
      }
      if (onlyCash && !e.hasCashPrize) return false;
      if (onlyOnline && e.format !== 'online') return false;
      if (onlyNoCode && !e.noCodeFriendly) return false;
      if (onlyStarred && !starredIds.has(e.id)) return false;
      if (regionFilter !== 'all' && e.region !== regionFilter) return false;
      if (selectedSource && !e.sources.some((s) => s.id === selectedSource)) return false;
      if (q) {
        const hay = `${e.title} ${e.organizer} ${e.summary} ${e.prizeText} ${e.location} ${e.tags.join(' ')} ${e.sources.map((s) => s.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortMode === 'niche') return b.nicheScore - a.nicheScore;
      if (sortMode === 'participants') {
        const pa = typeof a.participantsCount === 'number' && a.participantsCount > 0 ? a.participantsCount : Number.MAX_SAFE_INTEGER;
        const pb = typeof b.participantsCount === 'number' && b.participantsCount > 0 ? b.participantsCount : Number.MAX_SAFE_INTEGER;
        if (pa !== pb) return pa - pb;
        return b.nicheScore - a.nicheScore;
      }
      if (sortMode === 'prize') return (b.prizeAmountCny || 0) - (a.prizeAmountCny || 0);
      if (sortMode === 'newest') return Date.parse(b.firstSeenAt || '') - Date.parse(a.firstSeenAt || '');
      // deadline soonest first
      const aMs = a.deadline ? Date.parse(a.deadline) : Number.MAX_SAFE_INTEGER;
      const bMs = b.deadline ? Date.parse(b.deadline) : Number.MAX_SAFE_INTEGER;
      const aExp = aMs < nowMs;
      const bExp = bMs < nowMs;
      if (aExp !== bExp) return aExp ? 1 : -1;
      if (aMs !== bMs) return aMs - bMs;
      return b.nicheScore - a.nicheScore;
    });

    return list;
  }, [
    allEvents,
    nowMs,
    hideExpired,
    onlyNew,
    onlySoon,
    onlyHighNiche,
    onlySniper,
    onlySmall,
    excludeVideo,
    onlyCash,
    onlyOnline,
    onlyNoCode,
    onlyStarred,
    starredIds,
    regionFilter,
    selectedSource,
    search,
    sortMode,
  ]);

  const resetFilters = () => {
    setSearch('');
    setOnlyNew(false);
    setOnlySoon(false);
    setOnlyHighNiche(false);
    setOnlySniper(false);
    setOnlySmall(false);
    setExcludeVideo(false);
    setOnlyCash(false);
    setOnlyOnline(false);
    setOnlyNoCode(false);
    setOnlyStarred(false);
    setRegionFilter('all');
    setSelectedSource(null);
  };

  const hasActiveFilters =
    Boolean(search) ||
    onlyNew ||
    onlySoon ||
    onlyHighNiche ||
    onlySniper ||
    onlySmall ||
    excludeVideo ||
    onlyCash ||
    onlyOnline ||
    onlyNoCode ||
    onlyStarred ||
    regionFilter !== 'all' ||
    selectedSource !== null;

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(eventsToMarkdown(filteredEvents));
      showToast(`已复制当前 ${filteredEvents.length} 场比赛的 Markdown 表格到剪贴板！`);
    } catch {
      showToast('复制失败，请检查浏览器剪贴板权限');
    }
  };

  const handleDownloadCsv = () => {
    const csv = eventsToCsv(filteredEvents);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wild-ai-radar-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已导出 ${filteredEvents.length} 条记录为 CSV 表格`);
  };

  const chipCls = (active: boolean) =>
    `inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
      active
        ? 'border-[#A3FF57]/70 bg-[#A3FF57]/15 text-[#A3FF57]'
        : dark
          ? 'border-white/[0.09] bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:bg-white/[0.07]'
          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
    }`;

  return (
    <div
      className={`min-h-screen transition-colors ${
        dark
          ? 'bg-[#090A0F] text-[#F4F3EE] radar-grid-bg'
          : 'bg-[#F6F7FB] text-slate-900 radar-grid-light'
      }`}
    >
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-[#A3FF57]/40 bg-[#11141E]/95 px-4 py-2.5 text-xs font-medium text-[#F4F3EE] shadow-2xl backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-[#A3FF57]" />
          {toast}
        </div>
      )}

      {/* Header */}
      <header
        className={`border-b backdrop-blur-xl ${
          dark ? 'border-white/[0.08] bg-[#090A0F]/80' : 'border-slate-200/80 bg-white/80'
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#A3FF57] text-zinc-950 shadow-lg shadow-[#A3FF57]/20">
                  <Radar className="h-5 w-5" />
                </div>
                <h1 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
                  野生 AI 比赛雷达
                  <span className="ml-2 font-mono-num text-xs font-semibold uppercase tracking-widest text-[#A3FF57]">
                    WILD AI RADAR
                  </span>
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    apiOnline
                      ? 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300'
                      : dark
                        ? 'border-white/10 bg-white/[0.04] text-zinc-400'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      apiOnline ? 'bg-emerald-400 animate-radar-pulse' : 'bg-sky-400'
                    }`}
                  />
                  {apiModeLabel}
                </span>
              </div>
              <p className={`mt-1.5 text-xs leading-relaxed ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>
                多源自动抓取国内野生黑客松、大厂低门槛赛与海外线上美元赛 · 自动去重、计算小众指数与截稿倒计时
                {snapshot?.generatedAt && (
                  <span className="font-mono-num ml-2 inline-block whitespace-nowrap opacity-80">
                    · 上次同步：{formatRelativeTime(snapshot.generatedAt)}
                    {snapshot.stats.dedupedCount ? `（已去重 ${snapshot.stats.dedupedCount} 条）` : ''}
                  </span>
                )}
              </p>
            </div>

            {/* Action Toolbar */}
            <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-[#A3FF57] px-3.5 py-2 text-xs font-bold text-zinc-950 shadow-md shadow-[#A3FF57]/15 transition hover:bg-[#b8ff7e] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                {refreshing ? '抓取中...' : '一键刷新'}
              </button>

              <button
                onClick={() => setShowSubmit(true)}
                className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  dark
                    ? 'border-white/15 bg-white/[0.05] text-white hover:border-[#A3FF57]/60 hover:text-[#A3FF57]'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-500'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                手动收录
              </button>

              <button
                onClick={() => setShowMonitor((v) => !v)}
                className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                  showMonitor
                    ? 'border-[#A3FF57]/60 bg-[#A3FF57]/15 text-[#A3FF57]'
                    : dark
                      ? 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                抓取源 ({snapshot?.sources?.length || 0})
              </button>

              <button
                onClick={() => setShowDeploy(true)}
                className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                  dark
                    ? 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Cloud className="h-3.5 w-3.5" />
                公网部署
              </button>

              <button
                onClick={() => setDark((d) => !d)}
                title="切换明暗主题"
                className={`shrink-0 rounded-xl border p-2 transition cursor-pointer ${
                  dark
                    ? 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* 4 Interactive KPI Strip */}
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              onClick={resetFilters}
              className={`rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                dark
                  ? 'border-white/[0.08] bg-white/[0.03] hover:border-white/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className={`text-[11px] ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>进行中野生赛事</div>
              <div className="font-mono-num mt-0.5 text-xl font-bold">{kpis.active}</div>
            </button>

            <button
              onClick={() => {
                resetFilters();
                setOnlyNew(true);
              }}
              className={`rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                onlyNew
                  ? 'border-[#A3FF57]/70 bg-[#A3FF57]/12'
                  : dark
                    ? 'border-white/[0.08] bg-white/[0.03] hover:border-[#A3FF57]/40'
                    : 'border-slate-200 bg-white hover:border-emerald-400'
              }`}
            >
              <div className="flex items-center gap-1 text-[11px] text-[#A3FF57]">
                <Sparkles className="h-3 w-3" /> 72h 新发现
              </div>
              <div className="font-mono-num mt-0.5 text-xl font-bold text-[#A3FF57]">{kpis.newly}</div>
            </button>

            <button
              onClick={() => {
                resetFilters();
                setOnlySoon(true);
              }}
              className={`rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                onlySoon
                  ? 'border-[#FF6B4A]/70 bg-[#FF6B4A]/12'
                  : dark
                    ? 'border-white/[0.08] bg-white/[0.03] hover:border-[#FF6B4A]/40'
                    : 'border-slate-200 bg-white hover:border-orange-400'
              }`}
            >
              <div className="flex items-center gap-1 text-[11px] text-[#FF6B4A]">
                <Flame className="h-3 w-3" /> 7 天内即将截稿
              </div>
              <div className="font-mono-num mt-0.5 text-xl font-bold text-[#FF6B4A]">{kpis.soon}</div>
            </button>

            <button
              onClick={() => {
                resetFilters();
                setOnlyHighNiche(true);
              }}
              className={`rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                onlyHighNiche
                  ? 'border-sky-400/70 bg-sky-400/12'
                  : dark
                    ? 'border-white/[0.08] bg-white/[0.03] hover:border-sky-400/40'
                    : 'border-slate-200 bg-white hover:border-sky-400'
              }`}
            >
              <div className="text-[11px] text-sky-400">高小众宝藏 (≥75分)</div>
              <div className="font-mono-num mt-0.5 text-xl font-bold text-sky-400">{kpis.highNiche}</div>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-5">
        {/* Source Health Monitor */}
        {showMonitor && snapshot?.sources && (
          <SourceMonitor
            sources={snapshot.sources}
            selectedSource={selectedSource}
            dark={dark}
            onSelectSource={setSelectedSource}
          />
        )}

        {/* Filter & Search Bar */}
        <section
          className={`sticky top-3 z-30 rounded-2xl border p-4 backdrop-blur-xl shadow-lg ${
            dark
              ? 'border-white/[0.09] bg-[#10121B]/90'
              : 'border-slate-200 bg-white/95'
          }`}
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Search input */}
            <div className="relative flex-1 max-w-xl">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜比赛、主办方、奖金、城市、MCP / Skill / Vibe Coding / 公益..."
                className={`w-full rounded-xl border py-2 pl-10 pr-8 text-xs outline-none transition ${
                  dark
                    ? 'border-white/10 bg-white/[0.04] text-white placeholder-zinc-500 focus:border-[#A3FF57]/60'
                    : 'border-slate-200 bg-slate-50 text-slate-900 placeholder-slate-400 focus:border-emerald-500'
                }`}
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Right Controls: Sort + View Switch + Export */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className={`rounded-xl border px-3 py-2 text-xs font-medium outline-none cursor-pointer ${
                  dark
                    ? 'border-white/10 bg-white/[0.04] text-zinc-200'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <option value="deadline" className="bg-zinc-900 text-white">排序：截稿最快优先</option>
                <option value="niche" className="bg-zinc-900 text-white">排序：小众指数最高</option>
                <option value="participants" className="bg-zinc-900 text-white">排序：参赛人数最少</option>
                <option value="newest" className="bg-zinc-900 text-white">排序：最新发现优先</option>
                <option value="prize" className="bg-zinc-900 text-white">排序：奖池最高优先</option>
              </select>

              <div
                className={`inline-flex rounded-xl border p-0.5 ${
                  dark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-100'
                }`}
              >
                <button
                  onClick={() => setViewMode('cards')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                    viewMode === 'cards'
                      ? 'bg-[#A3FF57] text-zinc-950 font-semibold'
                      : dark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-slate-600'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" /> 卡片
                </button>
                <button
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-[#A3FF57] text-zinc-950 font-semibold'
                      : dark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-slate-600'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" /> 表格
                </button>
              </div>

              <button
                onClick={handleCopyMarkdown}
                title="复制当前筛选结果为 Markdown 表格"
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium transition cursor-pointer ${
                  dark
                    ? 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Copy className="h-3.5 w-3.5" /> MD
              </button>

              <button
                onClick={handleDownloadCsv}
                title="导出当前筛选结果为 CSV 表格"
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium transition cursor-pointer ${
                  dark
                    ? 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            </div>
          </div>

          {/* Filter Chips Row */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button onClick={() => setOnlyNew((v) => !v)} className={chipCls(onlyNew)}>
              🆕 新发现
            </button>
            <button onClick={() => setOnlySoon((v) => !v)} className={chipCls(onlySoon)}>
              🔥 7天内截稿
            </button>
            <button onClick={() => setOnlyHighNiche((v) => !v)} className={chipCls(onlyHighNiche)}>
              💎 高小众 (≥75)
            </button>
            <button onClick={() => setOnlySniper((v) => !v)} className={chipCls(onlySniper)}>
              🎯 低竞争捡漏 (≤180人真奖)
            </button>
            <button onClick={() => setOnlySmall((v) => !v)} className={chipCls(onlySmall)}>
              🌱 小比赛/小赏金
            </button>
            <button onClick={() => setExcludeVideo((v) => !v)} className={chipCls(excludeVideo)}>
              🚫 屏蔽视频/短片
            </button>
            <button onClick={() => setOnlyCash((v) => !v)} className={chipCls(onlyCash)}>
              💰 有现金/美元奖
            </button>
            <button onClick={() => setOnlyOnline((v) => !v)} className={chipCls(onlyOnline)}>
              🌐 纯线上
            </button>
            <button onClick={() => setOnlyNoCode((v) => !v)} className={chipCls(onlyNoCode)}>
              🧩 零代码/Vibe友好
            </button>
            <button
              onClick={() => setRegionFilter((r) => (r === 'domestic' ? 'all' : 'domestic'))}
              className={chipCls(regionFilter === 'domestic')}
            >
              🇨🇳 仅国内
            </button>
            <button
              onClick={() => setRegionFilter((r) => (r === 'overseas' ? 'all' : 'overseas'))}
              className={chipCls(regionFilter === 'overseas')}
            >
              🌍 仅海外美元
            </button>
            <button onClick={() => setOnlyStarred((v) => !v)} className={chipCls(onlyStarred)}>
              <Bookmark className="h-3 w-3" /> 收藏 ({starredIds.size})
            </button>

            <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] opacity-75 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideExpired}
                onChange={(e) => setHideExpired(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#A3FF57]"
              />
              隐藏已截止
            </label>
          </div>

          {/* Active Source / Clear Banner */}
          {hasActiveFilters && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span className={dark ? 'text-zinc-400' : 'text-slate-500'}>
                  当前命中 <strong className="font-mono-num text-[#A3FF57]">{filteredEvents.length}</strong> / {allEvents.length} 场比赛
                </span>
                {selectedSource && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#A3FF57]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#A3FF57]">
                    来源：{snapshot?.sources.find((s) => s.id === selectedSource)?.name || selectedSource}
                    <button onClick={() => setSelectedSource(null)} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>
              <button onClick={resetFilters} className="text-xs text-[#A3FF57] hover:underline cursor-pointer">
                重置所有筛选
              </button>
            </div>
          )}
        </section>

        {/* Results Area */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className={`h-64 animate-pulse rounded-2xl border ${
                  dark ? 'border-white/[0.06] bg-white/[0.03]' : 'border-slate-200 bg-white'
                }`}
              />
            ))}
          </div>
        ) : filteredEvents.length === 0 ? (
          <div
            className={`rounded-2xl border py-16 text-center ${
              dark ? 'border-white/[0.08] bg-[#11131B]' : 'border-slate-200 bg-white'
            }`}
          >
            <p className="font-display text-base font-semibold">没有命中符合条件的比赛</p>
            <p className={`mt-1 text-xs ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>
              试试放宽筛选条件，或点击「手动收录链接」补充你发现的冷门好赛
            </p>
            <button
              onClick={resetFilters}
              className="mt-4 rounded-xl bg-[#A3FF57] px-4 py-2 text-xs font-bold text-zinc-950 cursor-pointer"
            >
              清空筛选
            </button>
          </div>
        ) : viewMode === 'cards' ? (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEvents.map((ev) => (
              <EventCard
                key={ev.id}
                event={ev}
                nowMs={nowMs}
                dark={dark}
                starred={starredIds.has(ev.id)}
                onToggleStar={toggleStar}
                onSelectSource={(id) => {
                  setSelectedSource((cur) => (cur === id ? null : id));
                  setShowMonitor(true);
                }}
              />
            ))}
          </section>
        ) : (
          <EventTable
            events={filteredEvents}
            nowMs={nowMs}
            dark={dark}
            starredIds={starredIds}
            onToggleStar={toggleStar}
            onSelectSource={(id) => {
              setSelectedSource((cur) => (cur === id ? null : id));
              setShowMonitor(true);
            }}
          />
        )}
      </main>

      {/* Footer */}
      <footer className={`mt-12 border-t py-6 text-center text-xs ${dark ? 'border-white/[0.06] text-zinc-500' : 'border-slate-200 text-slate-400'}`}>
        <div className="mx-auto max-w-7xl px-4">
          Wild AI Radar · 仅聚合各平台公开页面与开放接口信息，不绕过登录或反爬机制 · 参赛前请以各主办方原页公告为准
        </div>
      </footer>

      <SubmitModal
        open={showSubmit}
        dark={dark}
        apiOnline={apiOnline}
        onClose={() => setShowSubmit(false)}
        onSubmitted={handleManualSubmitted}
      />

      <DeployModal
        open={showDeploy}
        dark={dark}
        onClose={() => setShowDeploy(false)}
        onTriggeredGhAction={(msg) => showToast(msg)}
      />
    </div>
  );
}
