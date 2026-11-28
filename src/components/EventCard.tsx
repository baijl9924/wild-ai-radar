import React from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Calendar,
  Flame,
  Globe,
  MapPin,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type { CompetitionEvent } from '../types';
import { formatFormatLabel, getCountdown, isNewlyDiscovered } from '../utils/format';

interface EventCardProps {
  event: CompetitionEvent;
  nowMs: number;
  dark: boolean;
  starred: boolean;
  onToggleStar: (id: string) => void;
  onSelectSource: (sourceId: string) => void;
}

export const EventCard: React.FC<EventCardProps> = ({
  event,
  nowMs,
  dark,
  starred,
  onToggleStar,
  onSelectSource,
}) => {
  const cd = getCountdown(event.deadline, nowMs);
  const isNew = isNewlyDiscovered(event, nowMs, 72);

  const urgencyBadge = (() => {
    if (cd.urgency === 'expired') {
      return dark
        ? 'bg-zinc-800/90 text-zinc-400 border-zinc-700'
        : 'bg-slate-100 text-slate-500 border-slate-200';
    }
    if (cd.urgency === 'critical') {
      return 'bg-[#FF6B4A]/15 text-[#FF6B4A] border-[#FF6B4A]/40';
    }
    if (cd.urgency === 'soon') {
      return 'bg-amber-400/15 text-amber-400 border-amber-400/35';
    }
    if (cd.urgency === 'active') {
      return dark
        ? 'bg-emerald-400/12 text-emerald-300 border-emerald-400/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    return dark
      ? 'bg-white/[0.06] text-zinc-300 border-white/10'
      : 'bg-slate-100 text-slate-600 border-slate-200';
  })();

  const nicheColor =
    event.nicheScore >= 80
      ? 'text-[#A3FF57]'
      : event.nicheScore >= 68
        ? 'text-sky-400'
        : dark
          ? 'text-zinc-400'
          : 'text-slate-500';

  const nicheBarColor =
    event.nicheScore >= 80
      ? 'bg-[#A3FF57]'
      : event.nicheScore >= 68
        ? 'bg-sky-400'
        : 'bg-zinc-500';

  return (
    <article
      className={`group relative flex flex-col justify-between rounded-2xl border p-5 transition duration-200 ${
        dark
          ? 'border-white/[0.08] bg-[#11131B]/90 hover:border-[#A3FF57]/35 hover:bg-[#151824]'
          : 'border-slate-200/90 bg-white hover:border-emerald-400/60 hover:shadow-md'
      }`}
    >
      <div>
        {/* Top Row: Countdown + New + Region + Star */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <span
              className={`font-mono-num inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${urgencyBadge}`}
            >
              {cd.urgency === 'critical' && <Flame className="h-3 w-3" />}
              {cd.label}
            </span>

            {isNew && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#A3FF57]/40 bg-[#A3FF57]/15 px-2 py-0.5 text-[11px] font-bold text-[#A3FF57]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#A3FF57] animate-radar-pulse" />
                NEW
              </span>
            )}

            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                event.region === 'overseas'
                  ? dark
                    ? 'bg-sky-500/15 text-sky-300'
                    : 'bg-sky-50 text-sky-700'
                  : dark
                    ? 'bg-white/[0.06] text-zinc-300'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Globe className="h-3 w-3" />
              {event.region === 'overseas' ? '海外' : '国内'}·{formatFormatLabel(event.format)}
            </span>

            {event.noCodeFriendly && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  dark ? 'bg-violet-500/15 text-violet-300' : 'bg-violet-50 text-violet-700'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                低门槛/Vibe
              </span>
            )}
          </div>

          <button
            onClick={() => onToggleStar(event.id)}
            title={starred ? '取消收藏' : '收藏想冲'}
            className={`shrink-0 rounded-lg p-1.5 transition cursor-pointer ${
              starred
                ? 'bg-amber-400/20 text-amber-400'
                : dark
                  ? 'text-zinc-500 hover:bg-white/10 hover:text-zinc-200'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
            }`}
          >
            <Bookmark className="h-4 w-4" fill={starred ? 'currentColor' : 'none'} />
          </button>
        </div>

        {/* Title */}
        <a
          href={event.url}
          target="_blank"
          rel="noreferrer"
          className="group/title block"
        >
          <h3 className="font-display text-[16px] font-bold leading-snug tracking-tight transition group-hover/title:text-[#A3FF57] line-clamp-2">
            {event.title}
          </h3>
        </a>

        {/* Organizer */}
        <p className={`mt-1 text-xs truncate ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>
          {event.organizer}
        </p>

        {/* Prize Highlight */}
        <div
          className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
            event.hasCashPrize
              ? dark
                ? 'border-amber-400/25 bg-amber-400/[0.07] text-amber-300'
                : 'border-amber-200 bg-amber-50 text-amber-900'
              : dark
                ? 'border-white/[0.06] bg-white/[0.03] text-zinc-300'
                : 'border-slate-200/80 bg-slate-50 text-slate-700'
          }`}
        >
          <Trophy className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="font-medium leading-relaxed line-clamp-2">{event.prizeText}</span>
        </div>

        {/* Summary */}
        <p className={`mt-2.5 text-xs leading-relaxed line-clamp-2 ${dark ? 'text-zinc-400' : 'text-slate-600'}`}>
          {event.summary}
        </p>

        {/* Date & Location */}
        <div className={`mt-3 flex flex-col gap-1 text-[11px] ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span className="font-mono-num truncate">{event.dateText}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <MapPin className="h-3.5 w-3.5 shrink-0 opacity-70" />
              <span className="truncate">{event.location}</span>
            </div>
            {typeof event.participantsCount === 'number' && (
              <span className="font-mono-num inline-flex shrink-0 items-center gap-1 text-[11px]">
                <Users className="h-3 w-3 opacity-70" />
                {event.participantsCount}
              </span>
            )}
          </div>
        </div>

        {/* Tags */}
        {event.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {event.tags.slice(0, 5).map((tag) => (
              <span
                key={tag}
                className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                  dark ? 'bg-white/[0.05] text-zinc-300' : 'bg-slate-100 text-slate-600'
                }`}
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Footer: Niche Meter + Provenance + CTA */}
      <div className={`mt-4 border-t pt-3 ${dark ? 'border-white/[0.07]' : 'border-slate-100'}`}>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`text-[11px] font-medium ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>
              小众指数
            </span>
            <span className={`font-mono-num text-xs font-bold ${nicheColor}`}>
              {event.nicheScore}
            </span>
            <div className={`h-1.5 w-16 overflow-hidden rounded-full ${dark ? 'bg-white/10' : 'bg-slate-200'}`}>
              <div
                className={`h-full rounded-full ${nicheBarColor}`}
                style={{ width: `${event.nicheScore}%` }}
              />
            </div>
          </div>
          {event.nicheReasons[0] && (
            <span
              className={`truncate text-[10px] ${dark ? 'text-zinc-500' : 'text-slate-400'}`}
              title={event.nicheReasons.join(' · ')}
            >
              {event.nicheReasons.slice(0, 2).join(' · ')}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 min-w-0">
            {event.sources.map((src) => (
              <button
                key={src.id}
                onClick={() => onSelectSource(src.id)}
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition cursor-pointer ${
                  dark
                    ? 'border-white/10 bg-white/[0.03] text-zinc-400 hover:border-[#A3FF57]/50 hover:text-[#A3FF57]'
                    : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-emerald-400 hover:text-emerald-700'
                }`}
                title={`按来源筛选：${src.name}`}
              >
                {src.name}
              </button>
            ))}
          </div>

          <a
            href={event.url}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              dark
                ? 'bg-white/[0.07] text-white hover:bg-[#A3FF57] hover:text-zinc-950'
                : 'bg-slate-900 text-white hover:bg-emerald-600'
            }`}
          >
            直达
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </article>
  );
};
