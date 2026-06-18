# Phase 3.12J — Sub-phase 1: Signal Fingerprinting + Resolution Ledger

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans to implement task-by-task.

**Goal:** Create the signal fingerprinting system and flat resolution ledger that all subsequent sub-phases depend on. No scanners are modified in this sub-phase — only the data model and helpers.

**Architecture:** New `lib/signalLedger.ts` defines all types, SIGNAL_CONDITIONS constants, and storage helpers. Two existing interfaces gain optional fingerprint fields. DataControls gains one new export key. Nothing is written to the ledger yet — this sub-phase only provides the infrastructure.

**Tech Stack:** TypeScript, localStorage, Next.js 14

---

## Files to Inspect Before Starting

- `web/lib/brainLearningLoop.ts` — `LearningOpportunity` interface (lines 47–62)
- `web/lib/brainUpdate.ts` — `BrainUpdateProposal` interface (lines 27–49)
- `web/components/DataControls.tsx` — `ALL_KEYS` array and `KEY_LABELS` object (lines 12–58)

## Files to Create

- `web/lib/signalLedger.ts` — new file (full content in Task 1.1)

## Files to Modify

- `web/lib/brainLearningLoop.ts` — add two optional fields to `LearningOpportunity`
- `web/lib/brainUpdate.ts` — add two optional fields to `BrainUpdateProposal`
- `web/components/DataControls.tsx` — add one key to `ALL_KEYS` and `KEY_LABELS`

## localStorage Keys Touched

- **New (created empty):** `'war-room-signal-ledger-v1'`
- **Existing keys:** none touched, none reset

## Must Preserve

- All existing `LearningOpportunity` fields remain exactly as-is (new fields are optional)
- All existing `BrainUpdateProposal` fields remain exactly as-is (new fields are optional)
- DataControls export/import continues to work for all 21 existing keys
- Learning Loop panel still renders without errors
- Brain Update modal still renders without errors

---

## Task 1.1: Create `web/lib/signalLedger.ts`

**Files:**
- Create: `web/lib/signalLedger.ts`

- [ ] **Step 1: Create the file with this exact content**

```typescript
/**
 * Signal Resolution Ledger — Phase 3.12J
 *
 * Stores a record of how each Learning Loop signal was handled.
 * Scanners check this ledger before surfacing a signal, suppressing it if
 * the same condition was already resolved and the source data has not changed.
 *
 * localStorage key : 'war-room-signal-ledger-v1'
 * Storage shape    : flat ResolutionLedgerEntry[] — NOT wrapped in an object.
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

// ─── Locked condition key constants ──────────────────────────────────────────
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

// ─── Types ────────────────────────────────────────────────────────────────────

export type ResolutionStatus =
  | 'applied-resolved'             // applied + verified resolved
  | 'applied-still-detected'       // applied but scanner still sees the issue
  | 'applied-write-failed'         // apply ran but field did not actually change
  | 'rejected'                     // user: not useful for current source state
  | 'reviewed-today'               // suppress until midnight tonight
  | 'reviewed-7days'               // suppress for 7 days
  | 'reviewed-until-source-changes'// suppress while source hash matches
  | 'snoozed'                      // hidden until suppressUntil
  | 'dismissed-permanent';         // advanced action only; restorable

export type SuppressMode =
  | 'today'
  | 'seven-days'
  | 'until-source-changes'
  | 'permanent';

export interface ResolutionLedgerEntry {
  id: string;                    // stable — used by DataControls ID-based merge
  signalFingerprint: string;     // {sourceType}:{sourceId}:{conditionKey}
  sourceType: string;
  sourceId: string;
  conditionKey: string;
  status: ResolutionStatus;
  suppressMode: SuppressMode;
  sourceSnapshotHash: string;    // hash of condition-relevant fields at resolution time
  sourceSnapshotAfter?: string;  // hash after apply — set by verifyProposalResolution
  proposalId?: string;           // linked BrainUpdateProposal.id if any
  destination?: 'task' | 'knowledge' | 'client-field' | 'brain-update' | 'reviewed' | 'rejected';
  reason?: string;
  warningMessage?: string;       // set when status is applied-still-detected
  resolvedAt: string;            // ISO timestamp
  suppressUntil?: string;        // ISO timestamp — for today / seven-days / snoozed
  restoredAt?: string;           // set if restored from permanent dismiss
}

// ─── Storage ──────────────────────────────────────────────────────────────────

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

export function saveLedger(entries: ResolutionLedgerEntry[]): void {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(LEDGER_KEY, JSON.stringify(entries)); } catch { /* */ }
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

/** Clear permanent dismiss flag so the signal can resurface. */
export function restoreEntry(fp: string): void {
  const entries = safeRead();
  const idx = entries.findIndex(e => e.signalFingerprint === fp);
  if (idx === -1) return;
  entries[idx] = { ...entries[idx], restoredAt: new Date().toISOString() };
  saveLedger(entries);
}

/**
 * Remove ledger entries whose source record no longer exists.
 * Call occasionally (e.g. after imports) to prevent unbounded growth.
 * Returns number of entries removed.
 */
export function pruneOrphanedEntries(): number {
  const entries = safeRead();

  function readIds(key: string): Set<string> {
    try {
      const arr = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (!Array.isArray(arr)) return new Set();
      return new Set((arr as Array<{ id?: string }>).flatMap(x => x.id ? [x.id] : []));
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

  // These sourceTypes use non-record keys (singletons or text keys) — never prune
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

// ─── Suppression logic ────────────────────────────────────────────────────────

/**
 * Build a fingerprint → entry Map from the ledger for O(1) per-signal lookups.
 * Call once at the start of a scan, then pass the Map to isSignalSuppressedFromMap.
 */
export function buildLedgerMap(): Map<string, ResolutionLedgerEntry> {
  return new Map(safeRead().map(e => [e.signalFingerprint, e]));
}

/**
 * Check whether a signal should be suppressed.
 * applied-still-detected and applied-write-failed are NEVER suppressed —
 * they indicate an unresolved issue that must resurface.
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

  // Permanent dismiss suppresses unless explicitly restored
  if (entry.suppressMode === 'permanent' && !entry.restoredAt) return true;

  // Source data changed — allow the signal to resurface
  if (entry.sourceSnapshotHash !== currentSourceHash) return false;

  // Time-limited suppression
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

// ─── Date utilities used by Learning Loop action flows ────────────────────────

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
 * GUARDRAIL: never defaults to 'today' — returns 'backlog' when no date given.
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
  return undefined; // until-source-changes and permanent have no suppressUntil
}

/**
 * Default SuppressMode when Roland clicks "Mark Reviewed" on a signal card.
 * Keyed by LearningOpportunityType string.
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
```

- [ ] **Step 2: Verify the file saved correctly**

```powershell
# Run from war-room root
Test-Path "web\lib\signalLedger.ts"
# Expected: True
```

---

## Task 1.2: Add fingerprint fields to `LearningOpportunity`

**Files:**
- Modify: `web/lib/brainLearningLoop.ts`

- [ ] **Step 1: Open `web/lib/brainLearningLoop.ts`. Find the `LearningOpportunity` interface (around line 47). Add two optional fields at the end, before the closing brace:**

```typescript
export interface LearningOpportunity {
  id: string;
  type: LearningOpportunityType;
  title: string;
  reason: string;
  sourceType: string;
  sourceId?: string;
  confidence: LearningConfidence;
  riskLevel: LearningRisk;
  proposedAction: LearningProposedAction;
  canAutoApply: false;
  requiresApproval: true;
  createdAt: string;
  // Phase 3.12J — signal lifecycle fingerprinting
  signalFingerprint?: string;
  sourceSnapshotHash?: string;
}
```

The only change is adding the two `// Phase 3.12J` lines. All other fields are unchanged.

---

## Task 1.3: Add fingerprint fields to `BrainUpdateProposal`

**Files:**
- Modify: `web/lib/brainUpdate.ts`

- [ ] **Step 1: Open `web/lib/brainUpdate.ts`. Find the `BrainUpdateProposal` interface (around line 27). Add two optional fields at the end, before the closing brace:**

```typescript
export interface BrainUpdateProposal {
  id: string;
  targetSystem: string;
  targetRecordLabel: string;
  targetRecordId?: string;
  proposedAction: BrainUpdateAction;
  fieldName?: string;
  currentValue: string;
  proposedValue: string;
  originalProposedValue: string;
  editableProposedValue: string;
  reason: string;
  sourceSystem: string;
  sourceLabel: string;
  confidence: BrainUpdateConfidence;
  riskLevel: BrainUpdateRisk;
  urgency: BrainUpdateUrgency;
  urgencyReason: string;
  createdAt: string;
  updatedAt: string;
  status: BrainUpdateStatus;
  userEdited: boolean;
  // Phase 3.12J — optional; populated when proposal originates from a Learning Loop signal
  signalFingerprint?: string;
  sourceSnapshotHash?: string;
}
```

The only change is adding the two `// Phase 3.12J` lines. All other fields are unchanged.

---

## Task 1.4: Add ledger key to `DataControls`

**Files:**
- Modify: `web/components/DataControls.tsx`

- [ ] **Step 1: Open `web/components/DataControls.tsx`. Find `ALL_KEYS` (around line 12). Add the new key as the last entry:**

```typescript
export const ALL_KEYS = [
  'war-room-v1',
  'war-room-clients-v1',
  'war-room-jobs-v1',
  'war-room-ads-v1',
  'war-room-teas-v1',
  'war-room-agents-v1',
  'war-room-responses-v1',
  'war-room-daily-logs-v1',
  'war-room-voice-v1',
  'war-room-voice-settings-v1',
  'war-room-activity-v1',
  'war-room-analytics-intake-v1',
  'war-room-prospects-v1',
  'war-room-opportunities-v1',
  'war-room-opportunity-searches-v1',
  'war-room-rio-intakes-v1',
  'war-room-knowledge-v1',
  'war-room-ads-structure-v1',
  'war-room-ads-updates-v1',
  'war-room-calendar-v1',
  'war-room-brain-updates-v1',
  'war-room-signal-ledger-v1',   // Phase 3.12J — flat ResolutionLedgerEntry[]
];
```

- [ ] **Step 2: Find `KEY_LABELS` (around line 36). Add the label for the new key:**

```typescript
'war-room-brain-updates-v1':       'Brain Updates',
'war-room-signal-ledger-v1':       'Signal Ledger',
```

---

## Task 1.5: Curly-Quote Scan + TypeScript Check + Commit

**Files:**
- No files created/modified in this step — verification only

- [ ] **Step 1: Scan for curly-quote contamination in the new file**

```powershell
cd "D:\CLAUDE PROJECTS. D\roland-war-room\web"
$file = "lib\signalLedger.ts"
$text = Get-Content $file -Raw
if ($text -match [char]0x201C -or $text -match [char]0x201D) {
  Write-Host "CURLY QUOTES FOUND — fixing" -ForegroundColor Red
  $fixed = $text -replace [char]0x201C, '"' -replace [char]0x201D, '"'
  Set-Content $file $fixed -Encoding UTF8
} else {
  Write-Host "No curly quotes found" -ForegroundColor Green
}
```

Expected: `No curly quotes found`

- [ ] **Step 2: Run TypeScript check**

```powershell
cd "D:\CLAUDE PROJECTS. D\roland-war-room\web"
npx.cmd tsc --noEmit
```

Expected: no output (zero errors)

- [ ] **Step 3: Verify no existing app routes are broken**

```powershell
npx.cmd tsc --noEmit 2>&1 | Select-String "error"
```

Expected: no lines output

- [ ] **Step 4: Stage and commit**

```powershell
cd "D:\CLAUDE PROJECTS. D\roland-war-room\web"
git add lib/signalLedger.ts lib/brainLearningLoop.ts lib/brainUpdate.ts components/DataControls.tsx
git status --short
```

Expected: four `M` or `A` entries, nothing else.

```powershell
git commit -m @'
phase-3-12j-subphase-1-signal-ledger-types

Add signal fingerprinting infrastructure (no scanners wired yet):
- lib/signalLedger.ts: SIGNAL_CONDITIONS constants, ResolutionLedgerEntry
  type, flat localStorage helpers, isSignalSuppressedFromMap suppression
  logic, deriveDueDateLabel, computeSuppressUntil, MARK_REVIEWED_DEFAULT
- LearningOpportunity: optional signalFingerprint, sourceSnapshotHash
- BrainUpdateProposal: optional signalFingerprint, sourceSnapshotHash
- DataControls: war-room-signal-ledger-v1 added to ALL_KEYS + KEY_LABELS

No scanners modified. No localStorage data written yet.

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>
'@
```

---

## Stop Conditions Before Proceeding to Sub-phase 2

- [ ] `web/lib/signalLedger.ts` exists and is non-empty
- [ ] `npx tsc --noEmit` passes with zero errors
- [ ] `'war-room-signal-ledger-v1'` is in `DataControls.ALL_KEYS`
- [ ] `LearningOpportunity.signalFingerprint` is optional (existing code compiles unchanged)
- [ ] `BrainUpdateProposal.signalFingerprint` is optional (existing code compiles unchanged)
- [ ] No existing localStorage keys were touched or reset
- [ ] Commit created with message containing `phase-3-12j-subphase-1`

## Rollback

Delete `web/lib/signalLedger.ts`, revert the two interface edits and the DataControls edit. The new localStorage key `'war-room-signal-ledger-v1'` is empty at this stage — no user data at risk.

---

## Manual QA Checklist (Sub-phase 1)

These checks confirm the sub-phase is safe before starting Sub-phase 2.

| Check | How |
|---|---|
| App loads at `/` | Run `npm run dev`, open `http://localhost:3000` |
| Dashboard renders tasks | Tasks section visible with no console errors |
| `/brain` renders Learning Loop | Brain Room loads, Learning Loop panel shows |
| Brain Update modal opens | Click "Brain Update" button — modal opens, proposals load |
| DataControls export includes new key | Export JSON, confirm `war-room-signal-ledger-v1` key is present (value: `[]`) |
| DataControls import (replace) | Import own backup — no errors, existing data preserved |
| No TypeScript errors in browser console | Console is clean on `/brain` page |

---

*Sub-phase 1 plan complete. Stop here. Wait for approval before writing Sub-phase 2 plan or touching any source files.*
