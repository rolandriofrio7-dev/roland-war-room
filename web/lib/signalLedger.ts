/**
 * Signal Resolution Ledger â€" Phase 3.12J
 *
 * Stores a record of how each Learning Loop signal was handled.
 * Scanners check this ledger before surfacing a signal, suppressing it if
 * the same condition was already resolved and the source data has not changed.
 *
 * localStorage key : 'war-room-signal-ledger-v1'
 * Storage shape    : flat ResolutionLedgerEntry[] â€" NOT wrapped in an object.
 *   This allows DataControls to perform automatic ID-based array merge.
 *
 * Signal fingerprint format: {sourceType}:{sourceId}:{conditionKey}
 * Example: 'client:abc123:fill-field:nextAction'
 *
 * WARNING: SIGNAL_CONDITIONS values are baked into persisted fingerprints.
 * Renaming any value here will invalidate existing ledger entries, causing
 * previously resolved signals to reappear on the next scan.
 * Write a migration function at the bottom of this file if a rename is needed.
 */

// â"€â"€â"€ Locked condition key constants â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
// Add new constants freely. Never rename existing values.

export const SIGNAL_CONDITIONS = {
  CLIENT_FILL_GOAL:             'fill-field:goal',
  CLIENT_FILL_NEXT_ACTION:      'fill-field:nextAction',
  CLIENT_FILL_NEXT_CHECK_IN:    'fill-field:nextCheckIn',
  CLIENT_OVERDUE_NEXT_CHECK_IN: 'overdue:nextCheckIn',
  CLIENT_STALE_CONTEXT:         'stale-context',
  JOB_FILL_NEXT_FOLLOW_UP:      'fill-field:nextFollowUp',
  JOB_FILL_NOTES:               'fill-field:notes',
  KNOWLEDGE_NEEDS_REVIEW:       'needs-review',
  KNOWLEDGE_UNSAFE_FOR_JARVIS:  'unsafe-for-jarvis',
  TASK_MISSING_SCHEDULED_DATE:  'missing-scheduled-date',
  TASK_OPEN_BLOCKERS:           'open-blockers',
  DAILY_BLOCKER_REPEATED:       'blocker-repeated',
  RESPONSE_NOT_MINED:           'not-mined',
  RESPONSE_OPEN_ACTION_ITEMS:   'open-action-items',
  TEAS_STALE_CONTEXT:           'stale-context',
  TEAS_MISSING_DEADLINE:        'missing-deadline',
  PROSPECT_FILL_NEXT_FOLLOW_UP: 'fill-field:nextFollowUp',
  PROSPECT_OVERDUE_FOLLOW_UP:   'overdue:nextFollowUp',
} as const;

// â"€â"€â"€ Types â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€

export type ResolutionStatus =
  | 'applied-resolved'              // applied + verified resolved
  | 'applied-still-detected'        // applied but scanner still sees the issue
  | 'applied-write-failed'          // apply ran but field did not actually change
  | 'rejected'                      // user: not useful for current source state
  | 'reviewed-today'                // suppress until midnight tonight
  | 'reviewed-7days'                // suppress for 7 days
  | 'reviewed-until-source-changes' // suppress while source hash matches
  | 'snoozed'                       // hidden until suppressUntil
  | 'dismissed-permanent';          // advanced action only; restorable

export type SuppressMode =
  | 'today'
  | 'seven-days'
  | 'until-source-changes'
  | 'permanent';

export interface ResolutionLedgerEntry {
  id: string;                   // stable â€" used by DataControls ID-based merge
  signalFingerprint: string;    // {sourceType}:{sourceId}:{conditionKey}
  sourceType: string;
  sourceId: string;
  conditionKey: string;
  status: ResolutionStatus;
  suppressMode: SuppressMode;
  sourceSnapshotHash: string;   // hash of condition-relevant fields at resolution time
  sourceSnapshotAfter?: string; // hash after apply â€" set by verifyProposalResolution
  proposalId?: string;          // linked BrainUpdateProposal.id if any
  destination?: 'task' | 'knowledge' | 'client-field' | 'brain-update' | 'reviewed' | 'rejected';
  reason?: string;
  warningMessage?: string;      // set when status is applied-still-detected
  resolvedAt: string;           // ISO timestamp
  suppressUntil?: string;       // ISO timestamp â€" for today / seven-days / snoozed
  restoredAt?: string;          // set if restored from permanent dismiss
}

// â"€â"€â"€ Storage â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€

// ─── Stable hash ─────────────────────────────────────────────────────────────

function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + (v as unknown[]).map(stableStringify).join(',') + ']';
  const keys = Object.keys(v as object).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify((v as Record<string, unknown>)[k])).join(',') + '}';
}

/** Stable djb2-style hash of source state — used for suppression snapshot comparisons. */
export function hashState(data: unknown): string {
  const str = stableStringify(data);
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(31, h) + str.charCodeAt(i) | 0;
  }
  return (h >>> 0).toString(36);
}

const LEDGER_KEY = 'war-room-signal-ledger-v1';

function ledgerId(): string {
  return `sl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function safeRead(): ResolutionLedgerEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    const parsed = JSON.parse(raw ?? 'null');
    return Array.isArray(parsed) ? (parsed as ResolutionLedgerEntry[]) : [];
  } catch { return []; }
}

export function getLedger(): ResolutionLedgerEntry[] {
  return safeRead();
}

export function saveLedger(entries: ResolutionLedgerEntry[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(entries));
    return true;
  } catch { return false; }
}

export function getEntryForFingerprint(fp: string): ResolutionLedgerEntry | null {
  return safeRead().find(e => e.signalFingerprint === fp) ?? null;
}

/**
 * Add or replace a ledger entry for the given signal fingerprint.
 * Reuses the existing entry's id if one exists for the same fingerprint
 * so DataControls ID-based merge treats it as an update, not a duplicate.
 */
export function addLedgerEntry(
  entry: Omit<ResolutionLedgerEntry, 'id'>
): ResolutionLedgerEntry {
  const existing = safeRead();
  const prev = existing.find(e => e.signalFingerprint === entry.signalFingerprint);
  const id = prev?.id ?? ledgerId();
  const full: ResolutionLedgerEntry = { ...entry, id };
  const rest = existing.filter(e => e.signalFingerprint !== entry.signalFingerprint);
  saveLedger([...rest, full]);
  return full;
}

export function updateLedgerEntry(
  id: string,
  patch: Partial<ResolutionLedgerEntry>
): void {
  const entries = safeRead();
  const idx = entries.findIndex(e => e.id === id);
  if (idx === -1) return;
  entries[idx] = { ...entries[idx], ...patch };
  saveLedger(entries);
}

/**
 * Stamp restoredAt on a rejected ledger entry so isSignalSuppressedFromMap
 * treats it as unsuppressed (isRestoredAfterDecision rule).
 * Returns true when the ledger write succeeded; false on write failure or
 * entry-not-found. Caller MUST check the return value before mutating UI.
 */
export function restoreEntry(fp: string): boolean {
  const entries = safeRead();
  const idx = entries.findIndex(e => e.signalFingerprint === fp);
  if (idx === -1) return false;
  entries[idx] = { ...entries[idx], restoredAt: new Date().toISOString() };
  return saveLedger(entries);
}

/**
 * Remove ledger entries whose source record no longer exists in its store.
 * Call occasionally (e.g. after imports) to prevent unbounded growth.
 * Returns number of entries removed.
 */
export function pruneOrphanedEntries(): number {
  const entries = safeRead();

  function readIds(key: string): Set<string> {
    try {
      const arr = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (!Array.isArray(arr)) return new Set();
      return new Set(
        (arr as Array<{ id?: string }>).flatMap(x => (x.id ? [x.id] : []))
      );
    } catch { return new Set(); }
  }

  const SOURCE_IDS: Record<string, Set<string>> = {
    client:    readIds('war-room-clients-v1'),
    job:       readIds('war-room-jobs-v1'),
    task:      readIds('war-room-v1'),
    knowledge: readIds('war-room-knowledge-v1'),
    response:  readIds('war-room-responses-v1'),
    prospect:  readIds('war-room-prospects-v1'),
  };

  // These sourceTypes use non-record keys (singletons or text keys) â€" never prune
  const SKIP = new Set(['daily-log', 'teas', 'calendar-event', 'teas-lesson']);

  const before = entries.length;
  const pruned = entries.filter(e => {
    if (SKIP.has(e.sourceType)) return true;
    const ids = SOURCE_IDS[e.sourceType];
    return !ids || ids.has(e.sourceId);
  });
  if (pruned.length < before) saveLedger(pruned);
  return before - pruned.length;
}

// â"€â"€â"€ Suppression logic â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€

/**
 * Build a fingerprint -> entry Map from the ledger for O(1) per-signal lookups.
 * Call once at the start of a scan, then pass the Map to isSignalSuppressedFromMap.
 */
export function buildLedgerMap(): Map<string, ResolutionLedgerEntry> {
  return new Map(safeRead().map(e => [e.signalFingerprint, e]));
}

/**
 * Returns true only when restoredAt is a valid ISO timestamp strictly later
 * than resolvedAt. Defends against: missing fields, non-ISO strings, equal
 * timestamps, and the stale-import case where an older restoredAt predates
 * a newer rejection or permanent-dismiss decision.
 */
export function isRestoredAfterDecision(
  entry: ResolutionLedgerEntry
): boolean {
  if (!entry.restoredAt || !entry.resolvedAt) return false;
  const restoredTime = Date.parse(entry.restoredAt);
  const resolvedTime = Date.parse(entry.resolvedAt);
  return (
    Number.isFinite(restoredTime) &&
    Number.isFinite(resolvedTime) &&
    restoredTime > resolvedTime
  );
}

/**
 * Check whether a signal should be suppressed based on a preloaded ledger Map.
 * applied-still-detected and applied-write-failed are NEVER suppressed â€"
 * they indicate an unresolved issue that must resurface on the next scan.
 */
export function isSignalSuppressedFromMap(
  ledgerMap: Map<string, ResolutionLedgerEntry>,
  fp: string,
  currentSourceHash: string,
): boolean {
  const entry = ledgerMap.get(fp);
  if (!entry) return false;

  // Unresolved applies always resurface
  if (
    entry.status === 'applied-still-detected' ||
    entry.status === 'applied-write-failed'
  ) return false;

  // Rejected entry: unsuppressed when restoredAt is strictly later than resolvedAt
  if (entry.status === 'rejected' && isRestoredAfterDecision(entry)) return false;

  // Permanent dismiss: suppressed unless restoredAt is strictly later than resolvedAt
  if (entry.suppressMode === 'permanent' && !isRestoredAfterDecision(entry)) return true;

  // Source data changed â€" allow the signal to resurface
  if (entry.sourceSnapshotHash !== currentSourceHash) return false;

  // Time-limited suppression still active?
  if (entry.suppressUntil) {
    return new Date().toISOString() < entry.suppressUntil;
  }

  // Until-source-changes with matching hash
  return entry.suppressMode === 'until-source-changes';
}

/** Single-call version for use outside hot scan loops. */
export function isSignalSuppressed(fp: string, currentSourceHash: string): boolean {
  return isSignalSuppressedFromMap(buildLedgerMap(), fp, currentSourceHash);
}

// â"€â"€â"€ Date utilities used by Learning Loop action flows â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€

function localTodayStr(): string {
  return new Date().toLocaleDateString('en-CA');
}

function localTomorrowStr(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString('en-CA');
}

function localEndOfWeekStr(): string {
  const d = new Date();
  const daysUntilSunday = d.getDay() === 0 ? 0 : 7 - d.getDay();
  d.setDate(d.getDate() + daysUntilSunday);
  return d.toLocaleDateString('en-CA');
}

function endOfTodayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function daysFromNowISO(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString();
}

/**
 * Derive a DueDate label from a YYYY-MM-DD scheduledDate.
 * GUARDRAIL: returns 'backlog' when no date is given â€" never defaults to 'today'.
 */
export function deriveDueDateLabel(
  scheduledDate: string | undefined,
): 'today' | 'tomorrow' | 'this-week' | 'backlog' {
  if (!scheduledDate) return 'backlog';
  const today = localTodayStr();
  const tomorrow = localTomorrowStr();
  const endOfWeek = localEndOfWeekStr();
  if (scheduledDate === today) return 'today';
  if (scheduledDate === tomorrow) return 'tomorrow';
  if (scheduledDate <= endOfWeek) return 'this-week';
  return 'backlog';
}

/** Compute suppressUntil ISO string for a given SuppressMode. */
export function computeSuppressUntil(mode: SuppressMode): string | undefined {
  if (mode === 'today') return endOfTodayISO();
  if (mode === 'seven-days') return daysFromNowISO(7);
  return undefined; // until-source-changes and permanent use no suppressUntil
}

/**
 * Default SuppressMode when Roland clicks "Mark Reviewed" on a signal card.
 * Keyed by LearningOpportunityType string value.
 */
export const MARK_REVIEWED_DEFAULT: Record<string, SuppressMode> = {
  task:      'today',
  teas:      'today',
  rio:       'today',
  client:    'seven-days',
  ads:       'seven-days',
  knowledge: 'seven-days',
  response:  'until-source-changes',
  system:    'until-source-changes',
};

// ─── Canonical lifecycle write helper ─────────────────────────────────────────

/**
 * The single entry point for all Brain Kernel decision writes.
 * Call after Apply, Reject, Review, or Snooze — NEVER during scan.
 * Scanners must never call this function.
 *
 * Parses the fingerprint into sourceType / sourceId / conditionKey automatically.
 * Computes suppressUntil from suppressMode via computeSuppressUntil(),
 * unless explicitSuppressUntil is provided (Snooze — user-chosen return time).
 * Upserts by fingerprint via addLedgerEntry() — replaces any previous entry
 * for the same signal so DataControls ID-based merge treats it as an update.
 */
export function resolveSignal(params: {
  fingerprint: string;
  sourceSnapshotHash: string;
  status: ResolutionStatus;
  suppressMode: SuppressMode;
  /** Explicit suppression end (ISO). Used by Snooze — overrides computeSuppressUntil(suppressMode). */
  explicitSuppressUntil?: string;
  proposalId?: string;
  destination?: ResolutionLedgerEntry['destination'];
  reason?: string;
  warningMessage?: string;
}): ResolutionLedgerEntry {
  const {
    fingerprint, sourceSnapshotHash, status, suppressMode,
    explicitSuppressUntil, proposalId, destination, reason, warningMessage,
  } = params;

  // Fingerprint format: {sourceType}:{sourceId}:{conditionKey}
  // sourceId may not contain colons; conditionKey may (e.g. 'fill-field:nextAction')
  const parts = fingerprint.split(':');
  const sourceType   = parts[0] ?? '';
  const sourceId     = parts[1] ?? '';
  const conditionKey = parts.slice(2).join(':');

  return addLedgerEntry({
    signalFingerprint: fingerprint,
    sourceType,
    sourceId,
    conditionKey,
    status,
    suppressMode,
    sourceSnapshotHash,
    proposalId,
    destination,
    reason,
    warningMessage,
    resolvedAt:    new Date().toISOString(),
    suppressUntil: explicitSuppressUntil ?? computeSuppressUntil(suppressMode),
  });
}

