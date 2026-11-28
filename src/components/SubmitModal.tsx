import React, { useState } from 'react';
import { Globe, Link2, Loader2, Sparkles, X } from 'lucide-react';
import type { CompetitionEvent } from '../types';

interface SubmitModalProps {
  open: boolean;
  dark: boolean;
  apiOnline: boolean;
  onClose: () => void;
  onSubmitted: (ev: CompetitionEvent, persisted: 'api' | 'local') => void;
}

export const SubmitModal: React.FC<SubmitModalProps> = ({
  open,
  dark,
  apiOnline,
  onClose,
  onSubmitted,
}) => {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [organizer, setOrganizer] = useState('');
  const [deadline, setDeadline] = useState('');
  const [prizeText, setPrizeText] = useState('');
  const [location, setLocation] = useState('线上');
  const [region, setRegion] = useState<'domestic' | 'overseas'>('domestic');
  const [format, setFormat] = useState<'online' | 'offline' | 'hybrid'>('online');
  const [tagsInput, setTagsInput] = useState('手动收录, 野生赛');
  const [summary, setSummary] = useState('');
  const [noCodeFriendly, setNoCodeFriendly] = useState(true);

  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleAutoParse = async () => {
    setError(null);
    setHint(null);
    if (!url.trim()) {
      setError('请先粘贴比赛链接（支持腾讯文档、飞书文档、活动页、Devpost 等）');
      return;
    }
    if (!apiOnline) {
      setHint('当前为纯静态页面模式，无法跨域抓取网页标题，请直接手动填写下方表单。');
      return;
    }
    setParsing(true);
    try {
      const res = await fetch('/api/parse-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || '解析失败');
      const d = json.data;
      if (d.title && !title) setTitle(d.title);
      if (d.summary && !summary) setSummary(d.summary);
      if (d.region) setRegion(d.region);
      if (d.format) setFormat(d.format);
      if (typeof d.noCodeFriendly === 'boolean') setNoCodeFriendly(d.noCodeFriendly);
      if (Array.isArray(d.tags) && d.tags.length) {
        setTagsInput([...new Set(['手动收录', ...d.tags])].join(', '));
      }
      setHint(d.note || '已自动提取元数据');
    } catch (e) {
      setError(e instanceof Error ? e.message : '自动解析失败，请直接手动填写');
    } finally {
      setParsing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!url.trim() || !title.trim()) {
      setError('请填写「比赛标题」和「官方链接」');
      return;
    }
    setSubmitting(true);

    const payload = {
      title: title.trim(),
      url: url.trim(),
      organizer: organizer.trim() || '社区 / 人工收录',
      deadline: deadline ? `${deadline}T23:59:59+08:00` : null,
      dateText: deadline ? `截止 ${deadline}` : '近期开放（人工收录）',
      prizeText: prizeText.trim() || '见详情页',
      location: location.trim() || (format === 'online' ? '线上' : '见详情页'),
      region,
      format,
      noCodeFriendly,
      tags: tagsInput
        .split(/[,，、/]/)
        .map((t) => t.trim())
        .filter(Boolean),
      summary: summary.trim() || title.trim(),
    };

    try {
      if (apiOnline) {
        const res = await fetch('/api/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (res.ok && json.ok && json.item) {
          onSubmitted(
            {
              ...json.item,
              nicheScore: json.item.nicheScore ?? 86,
              nicheReasons: json.item.nicheReasons ?? ['人工挖掘信息差', '刚收录'],
            },
            json.persisted === 'browser-only' ? 'local' : 'api',
          );
          resetAndClose();
          return;
        }
      }

      // Fallback for pure static GitHub Pages mode: save to browser localStorage immediately
      const nowIso = new Date().toISOString();
      const localItem: CompetitionEvent = {
        id: `local-${Date.now().toString(36)}`,
        title: payload.title,
        url: payload.url,
        organizer: payload.organizer,
        region: payload.region,
        format: payload.format,
        location: payload.location,
        startDate: null,
        deadline: payload.deadline,
        dateText: payload.dateText,
        prizeText: payload.prizeText,
        prizeAmountCny: 0,
        hasCashPrize: /现金|奖金|万元|元|\$|美元/.test(payload.prizeText),
        hasResourceSupport: /算力|token|积分|内推|孵化|硬件/.test(`${payload.prizeText} ${payload.summary}`),
        noCodeFriendly: payload.noCodeFriendly,
        participantsCount: null,
        tags: payload.tags.length ? payload.tags : ['手动收录'],
        summary: payload.summary,
        coverUrl: '',
        nicheScore: 86,
        nicheReasons: ['人工挖掘信息差', '刚收录'],
        sources: [{ id: 'manual', name: '手动收录', url: payload.url }],
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
        isManual: true,
      };
      onSubmitted(localItem, 'local');
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setUrl('');
    setTitle('');
    setOrganizer('');
    setDeadline('');
    setPrizeText('');
    setSummary('');
    setHint(null);
    setError(null);
    onClose();
  };

  const inputCls = dark
    ? 'w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#A3FF57]/60 focus:ring-1 focus:ring-[#A3FF57]/40'
    : 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-400';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="手动收录野生比赛"
        className={`relative w-full max-w-xl rounded-2xl border p-6 shadow-2xl ${
          dark
            ? 'border-white/12 bg-[#11131B] text-[#F4F3EE] [color-scheme:dark]'
            : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <Link2 className="h-5 w-5 text-[#A3FF57]" />
              手动收录野生比赛
            </h2>
            <p className={`text-xs mt-0.5 ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>
              把群里刷到的腾讯文档、飞书文档、公众号或小众黑客松收入你的雷达看板
            </p>
          </div>
          <button
            onClick={resetAndClose}
            className={`rounded-lg p-1.5 transition ${dark ? 'hover:bg-white/10 text-zinc-400' : 'hover:bg-slate-100 text-slate-500'}`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium opacity-80">参赛链接 / 文档 URL *</label>
            <div className="flex gap-2">
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://docs.qq.com/doc/... 或任意赛事链接"
                className={inputCls}
              />
              <button
                type="button"
                onClick={handleAutoParse}
                disabled={parsing}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#A3FF57] px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-[#b5ff78] disabled:opacity-60 cursor-pointer"
              >
                {parsing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                自动解析
              </button>
            </div>
            {hint && <p className="mt-1.5 text-xs text-emerald-400">{hint}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium opacity-80">比赛标题 *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：AI 青年行——2026 高校好事计划"
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium opacity-80">主办方 / 社区</label>
              <input
                type="text"
                value={organizer}
                onChange={(e) => setOrganizer(e.target.value)}
                placeholder="例如：腾讯 SSV / 某高校社团"
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium opacity-80">截止日期</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium opacity-80">区域</label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as 'domestic' | 'overseas')}
                className={inputCls}
              >
                <option value="domestic" className="bg-zinc-900 text-white">🇨🇳 国内</option>
                <option value="overseas" className="bg-zinc-900 text-white">🌍 海外</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium opacity-80">形式</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as 'online' | 'offline' | 'hybrid')}
                className={inputCls}
              >
                <option value="online" className="bg-zinc-900 text-white">纯线上</option>
                <option value="offline" className="bg-zinc-900 text-white">线下</option>
                <option value="hybrid" className="bg-zinc-900 text-white">混合</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium opacity-80">地点 / 备注</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="线上 / 上海"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium opacity-80">奖金 / 权益</label>
              <input
                type="text"
                value={prizeText}
                onChange={(e) => setPrizeText(e.target.value)}
                placeholder="例如：总奖金 5 万元 + 算力 + 内推"
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium opacity-80">标签（逗号分隔）</label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Agent, 公益, 高校友好"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium opacity-80">一句话简介</label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="亮点、赛制要求或报名暗号..."
              className={inputCls}
            />
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={noCodeFriendly}
              onChange={(e) => setNoCodeFriendly(e.target.checked)}
              className="h-4 w-4 rounded accent-[#A3FF57]"
            />
            <span>零代码 / Vibe Coding / 不限专业友好</span>
          </label>

          {error && <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-400">{error}</p>}

          <div className="flex items-center justify-between pt-2">
            <span className={`inline-flex items-center gap-1.5 text-[11px] ${dark ? 'text-zinc-500' : 'text-slate-400'}`}>
              <Globe className="h-3.5 w-3.5" />
              {apiOnline ? '提交后直接持久化入库' : '静态模式：将保存在本地浏览器，可随时导出 JSON'}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={resetAndClose}
                className={`rounded-xl px-4 py-2 text-xs font-medium cursor-pointer ${
                  dark ? 'bg-white/5 hover:bg-white/10 text-zinc-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                取消
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#A3FF57] px-5 py-2 text-xs font-bold text-zinc-950 transition hover:bg-[#b8ff7e] disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                收入雷达库
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
