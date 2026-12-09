export interface SourceRef {
  id: string;
  name: string;
  url: string;
}

export interface CompetitionEvent {
  id: string;
  title: string;
  url: string;
  organizer: string;
  region: 'domestic' | 'overseas';
  format: 'online' | 'offline' | 'hybrid';
  location: string;
  startDate: string | null;
  deadline: string | null;
  dateText: string;
  prizeText: string;
  prizeAmountCny: number;
  hasCashPrize: boolean;
  hasResourceSupport: boolean;
  noCodeFriendly: boolean;
  participantsCount: number | null;
  tags: string[];
  summary: string;
  coverUrl: string;
  nicheScore: number;
  nicheReasons: string[];
  sources: SourceRef[];
  firstSeenAt: string;
  lastSeenAt: string;
  isManual: boolean;
}

export interface SourceHealth {
  id: string;
  name: string;
  url: string;
  category: string;
  status: 'ok' | 'empty' | 'error';
  count: number;
  latencyMs: number;
  error: string | null;
  checkedAt: string;
}

export interface RadarSnapshot {
  generatedAt: string;
  durationMs?: number;
  stats: {
    total: number;
    rawTotal?: number;
    dedupedCount?: number;
    newlyDiscoveredCount?: number;
    sourcesOk?: number;
    sourcesTotal?: number;
  };
  sources: SourceHealth[];
  events: CompetitionEvent[];
}

export type SortMode = 'deadline' | 'niche' | 'participants' | 'newest' | 'prize';
export type ViewMode = 'cards' | 'table';
