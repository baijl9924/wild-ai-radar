import React from 'react';
import { ArrowUpRight, Bookmark, Flame } from 'lucide-react';
import type { CompetitionEvent } from '../types';
import { formatFormatLabel, getCountdown, isNewlyDiscovered } from '../utils/format';

interface EventTableProps {
  events: CompetitionEvent[];
  nowMs: number;
  dark: boolean;
  starredIds: Set<string>;
  onToggleStar: (id: string) => void;
  onSelectSource: (sourceId: string) => void;
}

export const EventTable: React.FC<EventTableProps> = ({
  events,
  nowMs,
  dark,
  starredIds,
  onToggleStar,
  onSelectSource,
}) => {
  return (
    <div
      className={`overflow-x-auto rounded-2xl border ${
        dark ? 'border-white/[0.08] bg-[#11131B]/90' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <table className="w-full min-w-[860px] border-collapse text-left text-xs">
        <thead>
          <tr
            className={`border-b text-[11px] uppercase tracking-wider whitespace-nowrap ${
              dark ? 'border-white/[0.08] bg-white/[0.02] text-zinc-400' : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            <th className="py-3 pl-4 pr-2 w-14">收藏</th>
            <th className="py-3 px-3 w-36">截止倒计时</th>
            <th className="py-3 px-3">比赛名称 & 标签</th>
            <th className="py-3 px-3 w-28">区域/形式</th>
            <th className="py-3 px-3 w-52">奖金 / 权益</th>
            <th className="py-3 px-3 w-24 text-center">小众指数</th>
            <th className="py-3 px-3 w-36">信息来源</th>
            <th className="py-3 pl-2 pr-4 w-20 text-right">入口</th>
          </tr>
        </thead>
        <tbody className={`divide-y ${dark ? 'divide-white/[0.06]' : 'divide-slate-100'}`}>
          {events.map((ev) => {
            const cd = getCountdown(ev.deadline, nowMs);
            const isNew = isNewlyDiscovered(ev, nowMs, 72);
            const starred = starredIds.has(ev.id);

            return (
              <tr
                key={ev.id}
                className={`transition ${
                  dark ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-50/90'
                }`}
              >
                <td className="py-3 pl-4 pr-2 align-middle">
                  <button
                    onClick={() => onToggleStar(ev.id)}
                    className={`rounded-md p-1 cursor-pointer ${
                      starred ? 'text-amber-400' : dark ? 'text-zinc-600 hover:text-zinc-300' : 'text-slate-300 hover:text-slate-600'
                    }`}
                  >
                    <Bookmark className="h-3.5 w-3.5" fill={starred ? 'currentColor' : 'none'} />
                  </button>
                </td>
                <td className="py-3 px-3 align-middle">
                  <div className="flex flex-col gap-0.5">
                    <span
                      className={`font-mono-num inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        cd.urgency === 'critical'
                          ? 'bg-[#FF6B4A]/15 text-[#FF6B4A]'
                          : cd.urgency === 'soon'
                            ? 'bg-amber-400/15 text-amber-400'
                            : cd.urgency === 'active'
                              ? dark
                                ? 'bg-emerald-400/12 text-emerald-300'
                                : 'bg-emerald-50 text-emerald-700'
                              : dark
                                ? 'bg-white/[0.06] text-zinc-400'
                                : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {cd.urgency === 'critical' && <Flame className="h-3 w-3" />}
                      {cd.shortLabel}
                    </span>
                    <span className={`font-mono-num text-[10px] ${dark ? 'text-zinc-500' : 'text-slate-400'}`}>
                      {ev.deadline ? ev.deadline.slice(0, 10) : ev.dateText.slice(0, 16)}
                    </span>
                  </div>
                </td>
                <td className="py-3 px-3 align-middle">
                  <div className="flex items-center gap-1.5">
                    {isNew && (
                      <span className="shrink-0 rounded bg-[#A3FF57]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#A3FF57]">
                        NEW
                      </span>
                    )}
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-display font-semibold hover:text-[#A3FF57] line-clamp-1"
                    >
                      {ev.title}
                    </a>
                  </div>
                  <div className={`mt-1 flex flex-wrap items-center gap-1.5 text-[10px] ${dark ? 'text-zinc-500' : 'text-slate-400'}`}>
                    <span className="truncate max-w-[180px]">{ev.organizer}</span>
                    {ev.tags.slice(0, 3).map((t) => (
                      <span key={t} className={dark ? 'text-zinc-400' : 'text-slate-500'}>
                        #{t}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="py-3 px-3 align-middle">
                  <span className={dark ? 'text-zinc-300' : 'text-slate-700'}>
                    {ev.region === 'overseas' ? '🌍 海外' : '🇨🇳 国内'}·{formatFormatLabel(ev.format)}
                  </span>
                </td>
                <td className="py-3 px-3 align-middle">
                  <span
                    className={`line-clamp-2 ${
                      ev.hasCashPrize ? (dark ? 'text-amber-300 font-medium' : 'text-amber-700 font-medium') : dark ? 'text-zinc-400' : 'text-slate-600'
                    }`}
                  >
                    {ev.prizeText}
                  </span>
                </td>
                <td className="py-3 px-3 align-middle text-center">
                  <span
                    className={`font-mono-num inline-block rounded-lg px-2 py-0.5 text-xs font-bold ${
                      ev.nicheScore >= 80
                        ? 'bg-[#A3FF57]/15 text-[#A3FF57]'
                        : ev.nicheScore >= 68
                          ? 'bg-sky-500/15 text-sky-400'
                          : dark
                            ? 'bg-white/[0.06] text-zinc-400'
                            : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {ev.nicheScore}
                  </span>
                </td>
                <td className="py-3 px-3 align-middle">
                  <div className="flex flex-wrap gap-1">
                    {ev.sources.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => onSelectSource(s.id)}
                        className={`rounded border px-1.5 py-0.5 text-[10px] cursor-pointer ${
                          dark
                            ? 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-[#A3FF57]'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-emerald-700'
                        }`}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </td>
                <td className="py-3 pl-2 pr-4 align-middle text-right">
                  <a
                    href={ev.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-[#A3FF57] hover:underline"
                  >
                    打开
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
