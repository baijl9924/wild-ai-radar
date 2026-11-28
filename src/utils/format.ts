import type { CompetitionEvent } from '../types';

export interface CountdownInfo {
  label: string;
  shortLabel: string;
  urgency: 'expired' | 'critical' | 'soon' | 'active' | 'unknown';
  remainingMs: number | null;
}

export function getCountdown(deadline: string | null, nowMs: number): CountdownInfo {
  if (!deadline) {
    return { label: '见详情日程', shortLabel: '见日程', urgency: 'unknown', remainingMs: null };
  }
  const target = Date.parse(deadline);
  if (Number.isNaN(target)) {
    return { label: '见详情日程', shortLabel: '见日程', urgency: 'unknown', remainingMs: null };
  }
  const diff = target - nowMs;
  if (diff <= 0) {
    return { label: '已截止', shortLabel: '已截止', urgency: 'expired', remainingMs: diff };
  }

  const totalHours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

  if (days === 0) {
    return {
      label: `剩 ${hours}h ${mins}m`,
      shortLabel: `剩 ${hours}h ${mins}m`,
      urgency: 'critical',
      remainingMs: diff,
    };
  }
  if (days <= 3) {
    return {
      label: `剩 ${days}天 ${hours}时`,
      shortLabel: `剩${days}天`,
      urgency: 'critical',
      remainingMs: diff,
    };
  }
  if (days <= 7) {
    return {
      label: `剩 ${days}天 ${hours}时`,
      shortLabel: `剩${days}天`,
      urgency: 'soon',
      remainingMs: diff,
    };
  }
  return {
    label: `剩 ${days} 天`,
    shortLabel: `${days}天`,
    urgency: 'active',
    remainingMs: diff,
  };
}

export function isNewlyDiscovered(ev: CompetitionEvent, nowMs: number, windowHours = 72): boolean {
  const seen = Date.parse(ev.firstSeenAt || '');
  if (Number.isNaN(seen)) return false;
  return nowMs - seen <= windowHours * 3600 * 1000;
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return '未知';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  return new Date(ts).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function formatFormatLabel(fmt: CompetitionEvent['format']): string {
  if (fmt === 'online') return '线上';
  if (fmt === 'offline') return '线下';
  return '混合';
}

export function eventsToMarkdown(events: CompetitionEvent[]): string {
  const header = '| 截止时间 | 赛事名称 | 形式 | 奖金 / 权益 | 小众指数 | 来源 |\n| :--- | :--- | :--- | :--- | :---: | :--- |';
  const rows = events.map((e) => {
    const dl = e.deadline ? e.deadline.slice(0, 10) : e.dateText || '见官网';
    const title = `[${e.title.replace(/\|/g, '/')}](${e.url})`;
    const fmt = `${e.region === 'overseas' ? '海外' : '国内'}·${formatFormatLabel(e.format)}`;
    const prize = (e.prizeText || '见详情').replace(/\|/g, '/');
    const srcs = e.sources.map((s) => s.name).join(' + ');
    return `| ${dl} | ${title} | ${fmt} | ${prize} | ${e.nicheScore} | ${srcs} |`;
  });
  return [header, ...rows].join('\n');
}

export function eventsToCsv(events: CompetitionEvent[]): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const cols = ['标题', '截止时间', '日程', '区域', '形式', '地点', '奖金权益', '估算人民币奖池', '小众指数', '标签', '来源', '链接'];
  const lines = [cols.map(esc).join(',')];
  for (const e of events) {
    lines.push(
      [
        e.title,
        e.deadline ? e.deadline.slice(0, 10) : '',
        e.dateText,
        e.region === 'overseas' ? '海外' : '国内',
        formatFormatLabel(e.format),
        e.location,
        e.prizeText,
        e.prizeAmountCny,
        e.nicheScore,
        e.tags.join(' / '),
        e.sources.map((s) => s.name).join(' + '),
        e.url,
      ]
        .map(esc)
        .join(','),
    );
  }
  return '\uFEFF' + lines.join('\n');
}
