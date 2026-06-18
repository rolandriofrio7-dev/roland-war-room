// ─── Activity Log — shared types ─────────────────────────────────────────────

export type ActivityType =
  | 'export'
  | 'import-merge'
  | 'import-replace'
  | 'data-clear'
  | 'data-reset'
  | 'api-call'
  | 'api-error'
  | 'jarvis-data-change'
  | 'jarvis-api';

export type ActivitySource = 'user' | 'jarvis' | 'system';

export interface ActivityEntry {
  id: string;
  timestamp: string;
  type: ActivityType;
  summary: string;
  source: ActivitySource;
  meta?: Record<string, unknown>;
}
