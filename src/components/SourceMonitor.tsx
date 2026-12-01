import React from 'react';
import { Activity, CheckCircle2, AlertTriangle, ExternalLink, Clock } from 'lucide-react';
import type { SourceHealth } from '../types';

interface SourceMonitorProps {
  sources: SourceHealth[];
  selectedSource: string | null;
  dark: boolean;
  onSelectSource: (id: string | null) => void;
}

export const SourceMonitor: React.FC<SourceMonitorProps> = ({
  sources,
  selectedSource,
  dark,
  onSelectSource,
}) => {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        dark
          ? 'border-white/[0.08] bg-[#10121A]/90'
          : 'border-slate-200 bg-white/90 shadow-sm'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#A3FF57]" />
          <span className="font-display text-sm font-semibold">多源实时抓取通道监控</span>
          <span className={`text-xs ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>
            点击任意来源可单独筛选
          </span>
        </div>
        {selectedSource && (
          <button
            onClick={() => onSelectSource(null)}
            className="text-xs text-[#A3FF57] hover:underline cursor-pointer"
          >
            清除来源筛选
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {sources.map((s) => {
          const active = selectedSource === s.id;
          const ok = s.status === 'ok';
          const err = s.status === 'error';
          return (
            <div
              key={s.id}
              onClick={() => onSelectSource(active ? null : s.id)}
              className={`group flex flex-col justify-between rounded-xl border p-2.5 text-left transition cursor-pointer ${
                active
                  ? dark
                    ? 'border-[#A3FF57]/70 bg-[#A3FF57]/10'
                    : 'border-emerald-500 bg-emerald-50'
                  : dark
                    ? 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
                    : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100/70'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  {ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : err ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  )}
                  <span className="truncate text-xs font-semibold">{s.name}</span>
                </div>
                {s.url && (
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={`opacity-50 transition hover:opacity-100 ${dark ? 'text-zinc-300' : 'text-slate-600'}`}
                    title={`访问 ${s.name}`}
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-1">
                <span className={`truncate text-[10px] ${dark ? 'text-zinc-500' : 'text-slate-500'}`}>
                  {s.category}
                </span>
                <span className="font-mono-num shrink-0 text-[11px] font-semibold">
                  {s.count} 条
                  {s.latencyMs > 0 && (
                    <span className={`ml-1 font-normal ${dark ? 'text-zinc-500' : 'text-slate-400'}`}>
                      {s.latencyMs}ms
                    </span>
                  )}
                </span>
              </div>
              {s.error && (
                <p className="mt-1 truncate text-[10px] text-rose-400" title={s.error}>
                  {s.error}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
