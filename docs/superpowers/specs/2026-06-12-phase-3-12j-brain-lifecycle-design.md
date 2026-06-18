# Phase 3.12J — Brain Learning Loop Lifecycle Repair + Context Quality Engine
**Design Spec** · 2026-06-12 · Approved Approach B (five ordered sub-phases)

---

## 1. Problem Statement

The current Brain Scan → Learning Loop → Brain Update pipeline does not behave like a true learning lifecycle. The core failures:

1. **No signal fingerprinting.** Every scan generates new UUIDs. The same condition resurfaces forever.
2. **No resolution ledger.** Apply/Reject create no durable record. Scanners don't check what was already handled.
3. **Reject is a dead end.** No reason collected. Signal reappears on next scan.
4. **Learning Loop → Brain Update disconnect.** "Answer in Brain Update" can open an empty modal if no matching proposal exists.
5. **Task type has no real date.** `dueDate` is a label (`today/tomorrow/this-week/backlog`), not a YYYY-MM-DD date. Tasks can't be enriched for Calendar.
6. **Brain Integrity measures task volume, not context quality.** `brain.integrity` = alert/warn/good based on task counts — not missing fields, stale context, or unsafe knowledge.
7. **Apply doesn't verify resolution.** After Apply, the system never checks whether the underlying issue was actually fixed.

---

## 2. Lifecycle Architecture

```
Scan
  → Compute signalFingerprint + sourceSnapshotHash
  → Check Resolution Ledger (isSignalSuppressed?)
  → If suppressed: skip
  → If not suppressed: surface as Learning Loop opportunity

Roland chooses action on Learning Loop card:
  → Create Task
  → Save as Knowledge Rule
  → Answer in Brain Update (bridges to matching proposal)
  → Mark Reviewed (today / 7 days / until source changes)
  → Snooze (until date)
  → Reject with reason

Preview → Accept → Apply:
  → Write approved destination (task / knowledge / client field)
  → Write Resolution Ledger entry
  → Re-run relevant scanner slice to verify resolution
  → If resolved: ledger status = applied-resolved, signal suppressed
  → If still detected: ledger status = applied-still-detected
      → show ONE stable warning card (same fingerprint, not a new UUID)
      → do NOT suppress as resolved

On next scan:
  → isSignalSuppressed checks ledger
  → Source changed? Fingerprint mismatch → eligible to resurface
  → Snooze expired? → eligible to resurface
  → applied-still-detected? → surfaces as warning card, not duplicate
```

---

## 3. Guardrails (Roland's Approved Revisions)

These are non-negotiable constraints for every sub-phase:

1. **No fake task due dates.** If Roland provides a date, store `scheduledDate: YYYY-MM-DD` and derive the dashboard `dueDate` label from it. If no date is provided, ask or leave as `backlog`. Never default to `"today"`.
2. **`applied-still-detected` ≠ suppressed.** A write that still shows the issue is NOT resolved. Show one stable warning card. Do not create duplicate UUIDs.
3. **DataControls merge verified.** Ledger stored as flat `ResolutionLedgerEntry[]` array so existing ID-based merge works automatically.
4. **Stop points after each sub-phase.** Run `npx tsc --noEmit` and report changed files. Stop if schema/localStorage risk is found.
5. **Modal layering.** `ResponseReviewModal` uses the same `Z.modal = 60` layer and `createPortal` pattern as `BrainUpdateModal`.
6. **conditionKey values are locked constants** in `SIGNAL_CONDITIONS`. Renaming invalidates ledger continuity. See warning comment in `lib/signalLedger.ts`.
7. **Permanent dismiss is rare and restorable.** Default Reject = suppress until source changes. Permanent dismiss is an advanced action with Restore support.
8. **Brain Integrity score is Brain Room only.** Dashboard = execution load. Brain Room = context quality. Never show integrity score on Dashboard.
9. **Calendar destination deferred.** All-day field additions to Task are planned (additive schema only). Actual Calendar destination writes are NOT implemented in 3.12J.
10. **Nothing writes without preview, Accept, and Apply.** No auto-write in any path.

---

## 4. Sub-phase 1 — Signal Fingerprinting + Resolution Ledger

### 4.1 Signal Fingerprint Format

Every signal gets a stable string ID (not a UUID) computed from its source:

```
{sourceType}:{sourceId}:{conditionKey}
```

Examples:
```
client:abc123:fill-field:nextCheckIn
job:xyz789:fill-field:notes
knowledge:rule456:needs-review
response:resp001:not-mined
daily-log:blocker-teas-displaced:blocker-repeated
task:task999:missing-scheduled-date
```

`conditionKey` values are **locked constants** — see Section 4.3. Never use random strings or UUIDs.

### 4.2 Source Snapshot Hash

Captures only the fields directly relevant to the signal condition. Not `updatedAt`. Not the whole record.

```typescript
// Client missing nextCheckIn
sourceHash = `nextCheckIn:${client.nextCheckIn ?? ''}`

// Client stale context
sourceHash = `updatedAt:${client.updatedAt ?? ''}`

// Knowledge needs review
sourceHash = `verifiedStatus:${item.verifiedStatus}|lastReviewed:${item.lastReviewed}`

// Daily blocker repeated
sourceHash = `blockerNormalized:${normalizedText}|count:${repeatCount}`

// Task missing scheduled date
sourceHash = `scheduledDate:${task.scheduledDate ?? ''}|dueDate:${task.dueDate}`

// Response not mined
sourceHash = `minedForKnowledge:${response.minedForKnowledge ?? 'false'}`
```

If the relevant fields change → sourceHash changes → signal eligible to resurface.

### 4.3 SIGNAL_CONDITIONS Constants

```typescript
// WARNING: These condition keys are part of the signal fingerprint.
// Renaming any value here will invalidate existing resolution ledger entries,
// causing previously rejected/reviewed signals to reappear on the next scan.
// If a rename is absolutely necessary, write a ledger migration in signalLedger.ts.

export const SIGNAL_CONDITIONS = {
  CLIENT_FILL_NEXT_CHECK_IN:       'fill-field:nextCheckIn',
  CLIENT_FILL_GOAL:                'fill-field:goal',
  CLIENT_FILL_NEXT_ACTION:         'fill-field:nextAction',
  CLIENT_STALE_CONTEXT:            'stale-context',
  JOB_FILL_NEXT_FOLLOW_UP:         'fill-field:nextFollowUp',
  JOB_FILL_NOTES:                  'fill-field:notes',
  JOB_STALE_CONTEXT:               'stale-context',
  KNOWLEDGE_NEEDS_REVIEW:          'needs-review',
  KNOWLEDGE_UNSAFE_FOR_JARVIS:     'unsafe-for-jarvis',
  TASK_MISSING_SCHEDULED_DATE:     'missing-scheduled-date',
  DAILY_BLOCKER_REPEATED:          'blocker-repeated',
  RESPONSE_NOT_MINED:              'not-mined',
  TEAS_STALE_CONTEXT:              'stale-context',
  PROSPECT_FILL_NEXT_FOLLOW_UP:    'fill-field:nextFollowUp',
  PROSPECT_STALE_CONTEXT:          'stale-context',
} as const
```

### 4.4 Resolution Ledger Types

**New file: `lib/signalLedger.ts`**

```typescript
export type ResolutionStatus =
  | 'applied-resolved'            // applied + verified resolved
  | 'applied-still-detected'      // applied but scanner still sees the issue
  | 'applied-write-failed'        // apply ran but field did not change
  | 'rejected'                    // Roland: not useful for current source state
  | 'reviewed-today'              // Mark Reviewed: suppress until tomorrow
  | 'reviewed-7days'              // Mark Reviewed: suppress for 7 days
  | 'reviewed-until-source-changes'  // Mark Reviewed: suppress while source unchanged
  | 'snoozed'                     // hidden until expiresAt
  | 'dismissed-permanent'         // advanced action only, with Restore support

export type SuppressMode =
  | 'today'
  | 'seven-days'
  | 'until-source-changes'
  | 'permanent'

export interface ResolutionLedgerEntry {
  id: string                       // uuid, for ID-based DataControls merge
  signalFingerprint: string
  sourceType: string
  sourceId: string
  conditionKey: string
  status: ResolutionStatus
  suppressMode: SuppressMode
  sourceSnapshotHash: string       // hash at time of resolution
  sourceSnapshotAfter?: string     // hash after apply (set during verification)
  proposalId?: string              // linked BrainUpdateProposal if any
  destination?: 'task' | 'knowledge' | 'client-field' | 'brain-update' | 'reviewed' | 'rejected'
  reason?: string                  // reject/review reason text
  warningMessage?: string          // set if applied-still-detected
  resolvedAt: string               // ISO timestamp
  suppressUntil?: string           // ISO timestamp — for snooze / today / 7days
  restoredAt?: string              // set when restored from permanent dismiss
}
```

### 4.5 Storage Design

**localStorage key: `'war-room-signal-ledger-v1'`**

**Stored as a flat `ResolutionLedgerEntry[]` array** — not wrapped in an object. This ensures the existing DataControls ID-based merge works automatically without any DataControls code changes:

```typescript
// Write
localStorage.setItem('war-room-signal-ledger-v1', JSON.stringify(entries))

// Read
const entries: ResolutionLedgerEntry[] =
  JSON.parse(localStorage.getItem('war-room-signal-ledger-v1') ?? '[]')
```

DataControls merge behavior (confirmed from actual code): if both backup and current are arrays → ID-based merge (adds new entries, preserves existing). This is correct behavior for the ledger.

### 4.6 Ledger Helper Functions

```typescript
getLedger(): ResolutionLedgerEntry[]
saveLedger(entries: ResolutionLedgerEntry[]): void
getEntryForFingerprint(fp: string): ResolutionLedgerEntry | null
isSignalSuppressed(fp: string, currentSourceHash: string): boolean
addLedgerEntry(entry: Omit<ResolutionLedgerEntry, 'id'>): ResolutionLedgerEntry
updateLedgerEntry(id: string, patch: Partial<ResolutionLedgerEntry>): void
restoreEntry(fp: string): void       // clear restoredAt → re-enables
pruneOrphanedEntries(): void         // remove entries where sourceId no longer exists
```

**Suppression logic:**

```typescript
function isSignalSuppressed(fp: string, currentSourceHash: string): boolean {
  const entry = getEntryForFingerprint(fp)
  if (!entry) return false

  // Permanent dismiss always suppresses (unless restored)
  if (entry.suppressMode === 'permanent' && !entry.restoredAt) return true

  // Source changed → eligible to resurface (except permanent)
  if (entry.sourceSnapshotHash !== currentSourceHash) return false

  // Time-based suppression still active
  if (entry.suppressUntil) {
    return new Date().toISOString() < entry.suppressUntil
  }

  // Until-source-changes: suppress while hash matches
  return entry.suppressMode === 'until-source-changes'
}
```

### 4.7 LearningOpportunity + BrainUpdateProposal Updates

Add to `LearningOpportunity` (brainLearningLoop.ts):
```typescript
signalFingerprint: string      // generated at scan time
sourceSnapshotHash: string     // generated at scan time
```

Add to `BrainUpdateProposal` (brainUpdate.ts) — optional for backward compatibility:
```typescript
signalFingerprint?: string
sourceSnapshotHash?: string
```

### 4.8 DataControls Update

Add `'war-room-signal-ledger-v1'` to `ALL_KEYS` in `DataControls.tsx`. No other changes needed — the flat array storage ensures automatic ID-based merge.

### 4.9 Sub-phase 1 Stop Point

Before moving to Sub-phase 2:
- [ ] `lib/signalLedger.ts` creates, reads, and writes the ledger correctly
- [ ] `SIGNAL_CONDITIONS` constants are defined and exported
- [ ] `LearningOpportunity` and `BrainUpdateProposal` types compile with new fields
- [ ] DataControls exports the new key
- [ ] `npx tsc --noEmit` passes clean
- [ ] No existing localStorage keys touched or reset

---

## 5. Sub-phase 2 — Scanner Suppression

### 5.1 Pattern (applies to both scanners)

Both `generateLearningOpportunities()` (brainLearningLoop.ts) and `scanBrain()` (brainUpdate.ts) follow this pattern:

```typescript
// 1. Load ledger once at scan start — O(1) per signal
const ledgerEntries = getLedger()
const ledgerMap = new Map(ledgerEntries.map(e => [e.signalFingerprint, e]))

// 2. Per candidate signal (inside each scanner):
const fp = `${sourceType}:${sourceId}:${SIGNAL_CONDITIONS.XXX}`
const sourceHash = computeSourceHash(record, [...relevantFields])

if (isSignalSuppressedFromMap(ledgerMap, fp, sourceHash)) continue  // skip

// 3. Attach to emitted signal:
opportunity.signalFingerprint = fp
opportunity.sourceSnapshotHash = sourceHash
```

`isSignalSuppressedFromMap` is the same logic as `isSignalSuppressed` but reads from the preloaded Map to avoid repeated storage reads.

### 5.2 Per-Scanner Fingerprint Table

| Scanner | sourceType | sourceId | conditionKey constant |
|---|---|---|---|
| scanClients — missing nextCheckIn | `'client'` | `client.id` | `CLIENT_FILL_NEXT_CHECK_IN` |
| scanClients — missing goal | `'client'` | `client.id` | `CLIENT_FILL_GOAL` |
| scanClients — missing nextAction | `'client'` | `client.id` | `CLIENT_FILL_NEXT_ACTION` |
| scanClients — stale | `'client'` | `client.id` | `CLIENT_STALE_CONTEXT` |
| scanJobs — missing nextFollowUp | `'job'` | `job.id` | `JOB_FILL_NEXT_FOLLOW_UP` |
| scanJobs — missing notes | `'job'` | `job.id` | `JOB_FILL_NOTES` |
| scanKnowledge — needs review | `'knowledge'` | `item.id` | `KNOWLEDGE_NEEDS_REVIEW` |
| scanKnowledge — unsafe | `'knowledge'` | `item.id` | `KNOWLEDGE_UNSAFE_FOR_JARVIS` |
| scanDailyBlockers — repeated | `'daily-log'` | normalized blocker key | `DAILY_BLOCKER_REPEATED` |
| scanTaskOpportunities — missing date | `'task'` | `task.id` | `TASK_MISSING_SCHEDULED_DATE` |
| scanResponseOpportunities | `'response'` | `response.id` | `RESPONSE_NOT_MINED` |
| scanProspects — missing followUp | `'prospect'` | `prospect.id` | `PROSPECT_FILL_NEXT_FOLLOW_UP` |
| scanTEAS — stale | `'teas'` | `'teas-system'` | `TEAS_STALE_CONTEXT` |

### 5.3 applied-still-detected Handling

When a ledger entry has `status: 'applied-still-detected'` or `'applied-write-failed'`:

- The signal is NOT suppressed — `isSignalSuppressed()` returns `false` for these statuses
- The scanner re-surfaces it naturally on the next scan
- The Learning Loop card for this signal shows a `⚠` indicator: "Previously applied — still needs attention"
- It uses the SAME `signalFingerprint` — no new UUID
- Roland can apply again, reject, or mark reviewed

This prevents both the infinite-loop problem (duplicate UUIDs) and the blind-trust problem (hiding unresolved issues).

### 5.4 Sub-phase 2 Stop Point

Before moving to Sub-phase 3:
- [ ] Reject a signal → it does not reappear on next scan (source unchanged)
- [ ] Edit the source record → rejected signal is eligible to reappear
- [ ] Mark Reviewed (today) → does not reappear until tomorrow
- [ ] Snooze 7 days → does not reappear for 7 days
- [ ] Apply a fill-field proposal → if field is now filled, scanner no longer detects it
- [ ] Apply a fill-field proposal with an already-overdue date → `applied-still-detected` surfaces as ⚠ card, not a duplicate
- [ ] `npx tsc --noEmit` passes clean

---

## 6. Sub-phase 3 — Learning Loop Actions

### 6.1 Card UI Action Strip

Each Learning Loop opportunity card gets an action strip below title/reason. Buttons shown depend on `proposedAction`:

| proposedAction | Recommended (★) action | Always shown |
|---|---|---|
| `createTask` | Create Task ★ | Save as Knowledge / Mark Reviewed / Snooze / Reject |
| `updateTask` | Create Task ★ | Mark Reviewed / Snooze / Reject |
| `createKnowledge` | Save as Knowledge ★ | Create Task / Mark Reviewed / Snooze / Reject |
| `improveKnowledge` | Save as Knowledge ★ | Answer in Brain Update / Mark Reviewed / Snooze / Reject |
| `reviewClient` | Answer in Brain Update ★ | Mark Reviewed / Snooze / Reject |
| `reviewCampaign` | Answer in Brain Update | Mark Reviewed / Snooze / Reject |
| `flagStale` | Mark Reviewed ★ | Reject |
| `archiveUnsafe` | Answer in Brain Update ★ | Mark Reviewed / Snooze / Reject |
| `noWriteRecommendation` | Mark Reviewed ★ | Reject |

★ = "Recommended" chip (deterministic keyword heuristic, not AI-generated).

**Mobile**: action strip collapses to a `···` overflow menu that expands inline (not a bottom sheet, not a separate page).

### 6.2 Create Task Flow

**GUARDRAIL: No fake task dates. Never default to `dueDate: 'today'`.**

1. Roland clicks "Create Task" on a Learning Loop card
2. Inline guided panel expands below the card (not a full modal):
   - **Task title** — pre-filled from `opportunity.title`, editable
   - **Next concrete action** — required text input
   - **Due date** — natural language input, parsed to YYYY-MM-DD via `parseNaturalDate()`
     - If Roland provides a date: store `scheduledDate: YYYY-MM-DD`, derive `dueDate` label
     - If Roland skips: set `dueDate: 'backlog'`, no `scheduledDate`
     - Never set `dueDate: 'today'` unless Roland actually said "today"
   - **All-day or time-specific?** — default: all-day; if Roland adds a time, store `scheduledTime: HH:mm` and `allDay: false`
   - **Priority** — high / medium / low
   - **Section** — pre-selected from signal type, editable
3. Preview shows the full Task object before any write
4. **Accept** → validates (title required, nextAction required)
5. **Apply** → writes to `war-room-v1`, creates ledger entry `{destination: 'task', status: 'applied-resolved'}`
6. Signal suppressed

**dueDate derivation:**
```typescript
function deriveDueDateLabel(scheduledDate: string | undefined): DueDate {
  if (!scheduledDate) return 'backlog'
  const today = localTodayStr()               // YYYY-MM-DD local
  const tomorrow = localTomorrowStr()
  const endOfWeek = localEndOfWeekStr()       // Sunday of current week
  if (scheduledDate === today) return 'today'
  if (scheduledDate === tomorrow) return 'tomorrow'
  if (scheduledDate <= endOfWeek) return 'this-week'
  return 'backlog'
}
```

### 6.3 Save as Knowledge Rule Flow

1. Click "Save as Knowledge" → inline guided panel expands:
   - **Rule summary** — required
     - Validator: warn if text is < 20 chars, or contains first-person ("I did", "Roland"), or date references ("today", "this week") — these suggest one-time facts, not reusable rules
   - **Category** — pre-selected from signal type, editable
   - **Source type** — pre-selected: `'War Room Data'`
   - **Confidence** — High / Medium / Low (required)
2. Preview shows the full KnowledgeItem
3. **Accept → Apply** → writes to `war-room-knowledge-v1`
4. Ledger entry: `{destination: 'knowledge', status: 'applied-resolved'}`
5. Signal suppressed

### 6.4 Reject with Reason Flow

1. Click "Reject" → inline reason picker:
   - Not useful
   - Wrong source
   - Already handled
   - Not a rule / Not a task
   - Duplicate
   - Later
   - [Custom text — short input]
2. Roland selects → button becomes "Confirm Reject"
3. Click confirms → ledger entry: `{status: 'rejected', suppressMode: 'until-source-changes', reason: selectedReason}`
4. Card disappears from Learning Loop panel immediately
5. No preview/Accept/Apply needed for rejection (reject is not a write to a domain store)

**Permanent dismiss** is an advanced option, NOT shown in the default reject flow. It appears as a secondary link ("Dismiss permanently") only after Roland has already rejected a signal more than once (optional — may implement in follow-up).

### 6.5 Mark Reviewed Flow

1. Click "Mark Reviewed" → small inline choice:
   - Today only
   - 7 days
   - Until source changes
2. Smart default based on `opportunity.type`:

```typescript
const MARK_REVIEWED_DEFAULT: Record<LearningOpportunityType, SuppressMode> = {
  task:     'today',
  teas:     'today',
  rio:      'today',
  client:   'seven-days',
  ads:      'seven-days',
  knowledge:'seven-days',
  response: 'until-source-changes',
  system:   'until-source-changes',
}
```

3. Roland confirms or picks different option
4. Ledger entry: `{status: 'reviewed-today|reviewed-7days|reviewed-until-source-changes', suppressMode, suppressUntil}`
5. Card disappears

### 6.6 Snooze Flow

1. Click "Snooze" → date presets: Tomorrow / 3 days / 1 week / Custom
2. Ledger entry: `{status: 'snoozed', suppressMode: 'seven-days', suppressUntil: ISO}`
3. Card disappears

### 6.7 Answer in Brain Update Bridge

Before showing "Answer in Brain Update", check for a matching proposal:

```typescript
function findMatchingProposal(
  opp: LearningOpportunity,
  proposals: BrainUpdateProposal[]
): BrainUpdateProposal | null {
  // Match by fingerprint (primary path in 3.12J+)
  if (opp.signalFingerprint) {
    const byFp = proposals.find(p => p.signalFingerprint === opp.signalFingerprint)
    if (byFp) return byFp
  }
  // Fallback: match by sourceType + sourceId + active status
  return proposals.find(p =>
    p.targetSystem === opp.sourceType &&
    p.targetRecordId === opp.sourceId &&
    p.status !== 'applied' &&
    p.status !== 'rejected'
  ) ?? null
}
```

**If matching proposal found**: open `BrainUpdateModal` with new prop `focusProposalId`. Modal auto-scrolls to and highlights that proposal.

**If no matching proposal found**: "Answer in Brain Update" button shows inline message instead of opening the modal:
> "No matching Brain Update proposal for this signal. Choose another destination:"
> [Create Task] [Save as Knowledge] [Mark Reviewed]

No empty modal ever opens.

### 6.8 Response Review Flashcard (ResponseReviewModal)

The aggregate "N responses not mined" card shows a "Review" button.

**ResponseReviewModal** — new component at `components/brain/ResponseReviewModal.tsx`:
- Uses `createPortal(document.body)` at `zIndex: Z.modal` (same as BrainUpdateModal)
- Progress indicator: "2 of 8 reviewed"
- Per-response view:
  - Response title + short excerpt (first 200 chars)
  - Why system flagged it (`opportunity.reason`)
  - Actions: Save as Knowledge / Create Task / Ignore / Snooze / Skip for now
- "Skip for now" = no ledger entry, moves to next (reappears on next scan)
- "Ignore" = ledger entry `{status: 'rejected', reason: 'Not useful', suppressMode: 'until-source-changes'}`
- "Save as Knowledge" → same flow as 6.3, inline within the modal
- "Create Task" → same flow as 6.2, inline within the modal
- Each handled response creates a ledger entry
- Count on aggregate card decrements after each action
- Modal closes when all reviewed or Roland exits

### 6.9 Modal Layering

All modals use `Z.modal = 60` from `lib/zLayers.ts`. Both `BrainUpdateModal` and `ResponseReviewModal` use `createPortal(document.body)` with `zIndex: Z.modal`. No new z-index values introduced.

### 6.10 Sub-phase 3 Stop Point

Before moving to Sub-phase 4:
- [ ] Create Task from a signal → task appears in Dashboard, signal suppressed
- [ ] Create Task with no date → `dueDate: 'backlog'`, no `scheduledDate`
- [ ] Create Task with "Friday" → correct YYYY-MM-DD, correct label derived
- [ ] Create Task with "Friday at 2pm" → correct `scheduledDate` + `scheduledTime: '14:00'`, `allDay: false`
- [ ] Save as Knowledge → rule appears in Knowledge Base, signal suppressed
- [ ] Save as Knowledge with one-time-fact text → validator warns (does not block, just warns)
- [ ] Reject → signal does not reappear; card gone immediately
- [ ] Mark Reviewed (today) → correct `suppressUntil` set to midnight tonight
- [ ] Snooze 3 days → correct `suppressUntil` set
- [ ] "Answer in Brain Update" with matching proposal → modal opens focused to that proposal
- [ ] "Answer in Brain Update" with no matching proposal → inline message shown, no empty modal
- [ ] Response Review opens, shows one at a time, count decrements
- [ ] Mobile: action strip collapses to `···` menu, all actions accessible
- [ ] `npx tsc --noEmit` passes clean

---

## 7. Sub-phase 4 — Apply Verification + Brain Update Bridge

### 7.1 Apply Verification Flow

After `applyAcceptedProposals()` succeeds in `BrainUpdateModal.tsx`:

```typescript
// 1. Write resolution ledger entry (status: 'applied-resolved' tentatively)
const ledgerEntry = addLedgerEntry({
  signalFingerprint: proposal.signalFingerprint,
  sourceSnapshotHash: proposal.sourceSnapshotHash ?? '',
  status: 'applied-resolved',
  destination: 'brain-update',
  resolvedAt: new Date().toISOString(),
  suppressMode: 'until-source-changes',
})

// 2. Dispatch refresh event
if (applied > 0) {
  window.dispatchEvent(new CustomEvent('war-room-brain-applied'))
}

// 3. After React flush, verify resolution
setTimeout(() => {
  const result = verifyProposalResolution(proposal)
  if (!result.resolved) {
    updateLedgerEntry(ledgerEntry.id, {
      status: result.writeFailed ? 'applied-write-failed' : 'applied-still-detected',
      sourceSnapshotAfter: result.currentHash,
      warningMessage: result.warningMessage,
    })
    // Dispatch again so Brain Room shows the warning
    window.dispatchEvent(new CustomEvent('war-room-brain-applied'))
  } else {
    updateLedgerEntry(ledgerEntry.id, {
      sourceSnapshotAfter: result.currentHash,
    })
  }
}, 150)
```

### 7.2 verifyProposalResolution

```typescript
function verifyProposalResolution(proposal: BrainUpdateProposal): {
  resolved: boolean
  currentHash: string
  writeFailed: boolean
  warningMessage?: string
} {
  // Re-read the target record from localStorage
  // Recompute the condition check for this proposal type
  // Return whether the condition is still triggered
}
```

Implementation reads the same store as the scanner for this proposal type and checks the same condition. Wrapped in try/catch — on any error, returns `resolved: true` (fail-safe: don't block the apply).

### 7.3 Warning UI

The "Brain refreshed" banner in `BrainUpdateModal` shows after apply. If `applied-still-detected`:

```
✓ Applied N update(s) — Brain refreshed
⚠ [targetRecordLabel] — [fieldName] may still need attention.
  [warningMessage]
```

The warning is part of the applied tab display, not a blocking error.

### 7.4 BrainUpdateModal: focusProposalId Prop

Add optional `focusProposalId?: string` prop. When provided:
- Modal opens to the matching proposal's tab
- Scrolls to and applies a highlight ring to the matching `ProposalCard`
- Highlight fades after 2 seconds

### 7.5 Sub-phase 4 Stop Point

Before moving to Sub-phase 5A:
- [ ] Apply a fill-field proposal → ledger entry written with `applied-resolved`
- [ ] Apply a fill-field with already-overdue date → `applied-still-detected`, warning shows in modal
- [ ] Apply where field write failed → `applied-write-failed`, warning shows
- [ ] Brain Room refreshes after apply (existing event dispatch)
- [ ] `focusProposalId` scrolls to correct card in modal
- [ ] `npx tsc --noEmit` passes clean

---

## 8. Sub-phase 5A — Brain Integrity Score + Schema Extensions

### 8.1 Brain Integrity Score

**New file: `lib/brainIntegrity.ts`**

```typescript
export interface IntegrityDimension {
  key: string
  label: string
  count: number
  deduction: number
  isBonus?: boolean
}

export interface BrainIntegrityScore {
  score: number                        // 0–100
  state: 'good' | 'warn' | 'alert'
  dimensions: IntegrityDimension[]
  nextAction: string                   // highest-deduction dimension → plain English
  computedAt: string
}
```

**Scoring formula (start at 100, deduct):**

| Dimension | Per unit | Cap |
|---|---|---|
| Missing critical fields (fill-field proposals unsuppressed) | -3 | -20 |
| Stale context (client/ads/job/TEAS not updated 30+ days) | -4 | -15 |
| Unsafe/unreviewed knowledge rules | -5 | -20 |
| Unresolved high/critical signals (not in ledger) | -5 | -15 |
| Pending Brain Update proposals | -2 | -10 |
| Repeated blockers not in ledger | -3 | -10 |
| Unmined AI responses (not in ledger) | -1 | -8 |
| Jarvis-safe knowledge < 3 rules (flat penalty) | -5 | -5 |
| **Bonus**: applied-resolved ledger entries | +1 | +10 |
| **Bonus**: Jarvis-safe knowledge count | +0.5 | +5 |

Score is clamped to 0–100.

**State thresholds:**
- 80–100: `'good'`
- 50–79: `'warn'`
- 0–49: `'alert'`

**Task volume is NOT an input.** Dashboard execution count has zero weight here.

**`nextAction`**: plain-English string from the highest-deduction unsolved dimension. Example: "Fill 5 missing fields in Brain Update."

**`MythosSnapshot` update** (`lib/brainMapData.ts`):
```typescript
brain: {
  // existing fields preserved...
  integrity: Integrity           // existing — kept for backward compat
  integrityScore: BrainIntegrityScore  // new
}
```

**Display — Brain Room only** (`components/BrainHealthPanel.tsx` and `components/brain/BrainRoomShell.tsx`):
```
Brain Integrity: 74%   [warn]
─────────────────────────────────────
5 missing fields        −15 pts
2 unsafe rules          −10 pts
3 unresolved signals    −15 pts
Jarvis-safe coverage     +3 pts
─────────────────────────────────────
Next: Fill 5 missing fields in Brain Update
```

Dashboard (`/` page): **no integrity score shown**. Dashboard = execution load only.

### 8.2 Task Schema Extensions (additive, optional)

Add optional fields to `Task` in `lib/types.ts`:

```typescript
interface Task {
  // existing fields unchanged...
  scheduledTime?: string           // HH:mm — only if time-specific
  allDay?: boolean                 // true = all-day calendar item
  timeBlockLabel?: 'morning' | 'afternoon' | 'evening' | 'custom'
  nextAction?: string              // next concrete step
  reason?: string                  // source context / why this task exists
}
```

All fields are optional. No migration needed. No localStorage key changes. `store.ts` addTask function gains optional parameters for these fields.

### 8.3 Client Schema Extension (additive, optional)

Add optional field to `Client` in `lib/types.ts`:

```typescript
interface Client {
  // existing fields unchanged...
  nextCheckInTime?: string         // HH:mm — optional time component
}
```

`migrateClient()` in `clientsStore.ts` ensures old records get `nextCheckInTime: undefined` on load.

Guided Brain Update extraction update (`lib/guidedBrainUpdate.ts`):
- If answer contains time info AND field is `nextCheckIn`: extract `nextCheckInTime` as a separate field value
- Show note: "Time extracted as nextCheckInTime — date stored in nextCheckIn"
- Both fields go into separate proposals or a combined proposal with two field writes

### 8.4 Calendar Notes

Calendar destination writes are NOT implemented in 3.12J.

The new optional `allDay` and `scheduledTime` fields on Task are data model only — they allow future Calendar integration without breaking current behavior. CalendarView display of all-day tasks (if any) is assessed at implementation time without new code if the existing `startTime?: undefined` pattern already handles it.

### 8.5 Sub-phase 5A Stop Point

Before moving to Sub-phase 5B:
- [ ] `computeBrainIntegrityScore()` returns a plausible score with correct dimension breakdown
- [ ] Score does NOT include task volume as an input
- [ ] Score displays in Brain Room only (BrainHealthPanel + BrainRoomShell)
- [ ] Score does NOT appear on Dashboard
- [ ] New optional Task fields compile without breaking existing tasks
- [ ] `nextCheckInTime` on Client is optional and backward-compatible
- [ ] `migrateClient()` handles old records gracefully
- [ ] `npx tsc --noEmit` passes clean
- [ ] `npm run build` passes clean (all 24 pages)

---

## 9. Sub-phase 5B — Jarvis Commands + Full QA

### 9.1 New CommandTypes (additive to `lib/voiceTypes.ts`)

```typescript
| 'mark-signal-handled'
| 'snooze-signal'
| 'create-task-from-signal'
| 'save-signal-as-knowledge'
| 'show-signal-ledger'
```

### 9.2 Updated Command Behaviors

| Command | Behavior change |
|---|---|
| `what-is-missing-from-brain` | Ledger-aware: skip suppressed fill-field signals. Show count + top 3. |
| `what-should-jarvis-learn-next` | Ledger-aware: filter to unsuppressed opportunities only. |
| `run-brain-scan` | Add Brain Integrity score to output. Show percentage + top 2 dimensions. |
| `show-learning-loop` | Add ledger summary: "N suppressed, M active." |
| `what-brain-question` | Unchanged — uses Brain Update proposals. |
| `mark-signal-handled` | Creates `reviewed-7days` ledger entry for top unsuppressed signal. |
| `snooze-signal` | Creates `snoozed` ledger entry for top unsuppressed signal. |

Jarvis output format: what was detected → what question Roland should answer → where it goes → "nothing writes without approval."

### 9.3 Full QA Checklist

**Mandatory before Phase 3.12J is marked complete:**

| Surface | What to verify |
|---|---|
| /brain desktop — core panel | Brain Integrity score renders with percentage + breakdown |
| /brain desktop — Learning Loop panel | All 5 action buttons present; no empty modal opens |
| /brain desktop — map | Node states reflect integrity, not raw task count |
| BrainUpdateModal — pending | Proposals load, guided fix works |
| BrainUpdateModal — accepted | Apply writes correctly |
| BrainUpdateModal — applied-still-detected | Warning message renders in applied tab |
| BrainUpdateModal — rejected | Ledger entry created; card suppressed on next scan |
| BrainUpdateModal — focusProposalId | Opens to and highlights the correct card |
| ResponseReviewModal | Opens from aggregate card; one-at-a-time flow; count decrements |
| Import Preview modal | Renders above Brain Room; not behind it (z-index check) |
| Mobile /brain core | Integrity score readable; action strip accessible via `···` menu |
| Mobile /brain map | Touch targets OK; no overflow |
| Mobile BrainUpdateModal | Scrollable; Apply button accessible |
| Dashboard | Brain Integrity score NOT shown; task counts unchanged |
| Knowledge | No regressions |
| Ads | No regressions |
| DataControls — export | `war-room-signal-ledger-v1` included in export JSON |
| DataControls — import (merge) | Ledger entries ID-merged, no duplicates, no data loss |
| DataControls — import (replace) | Full replace works; existing behavior preserved |
| Jarvis: "what is missing from my brain" | Ledger-aware output; suppressed signals not listed |
| Jarvis: "run brain scan" | Shows integrity score in output |
| Post-apply scan | Applying a fill-field does not re-flag the same issue on next scan |
| Post-reject scan | Rejecting does not reappear on next scan (source unchanged) |
| Post-edit scan | Editing a rejected record's relevant field → signal eligible again |
| Curly quote scan | Run PowerShell curly-quote scan on all modified .ts/.tsx files before tsc |

---

## 10. Files to Change

### New Files

| File | Purpose |
|---|---|
| `lib/signalLedger.ts` | Ledger types, SIGNAL_CONDITIONS constants, storage helpers, suppression logic |
| `lib/brainIntegrity.ts` | Brain Integrity score computation |
| `components/brain/ResponseReviewModal.tsx` | Flashcard-style response review modal |

### Modified Files

| File | Change |
|---|---|
| `lib/types.ts` | Add optional Task fields; add optional `nextCheckInTime` to Client |
| `lib/store.ts` | `addTask` supports new optional fields |
| `lib/clientsStore.ts` | `migrateClient` handles `nextCheckInTime` |
| `lib/brainLearningLoop.ts` | Add fingerprint generation + ledger suppression per scanner |
| `lib/brainUpdate.ts` | Add fingerprint generation; post-apply verification; ledger entry on apply |
| `lib/guidedBrainUpdate.ts` | Task/Knowledge destination guided questions; `nextCheckInTime` extraction |
| `lib/brainMapData.ts` | Add `integrityScore` to `MythosSnapshot.brain` |
| `lib/voiceTypes.ts` | New CommandTypes |
| `lib/jarvisIntentRouter.ts` | New aliases for signal lifecycle commands |
| `lib/commandResponses.ts` | Updated handlers (ledger-aware, integrity score in output) |
| `components/BrainUpdateModal.tsx` | Apply verification; ledger entry; warning UI; `focusProposalId` prop |
| `components/brain/BrainRoomShell.tsx` | Full Learning Loop card redesign (action strip, all flows) |
| `components/BrainHealthPanel.tsx` | Brain Integrity score display |
| `components/DataControls.tsx` | Add `'war-room-signal-ledger-v1'` to `ALL_KEYS` |

### Assess at Implementation Time (may not need changes)

| File | Condition |
|---|---|
| `components/CalendarView.tsx` | Only if all-day task display is broken with current schema |

---

## 11. Risks

| Risk | Mitigation |
|---|---|
| conditionKey string renamed by mistake | SIGNAL_CONDITIONS constants with file-level warning comment |
| Ledger grows unbounded | `pruneOrphanedEntries()` at ledger load removes entries whose sourceId no longer exists |
| Suppression check performance | Load ledger once per scan into a Map; O(1) per signal lookup |
| Learning Loop card overcrowded on mobile | Action strip collapses to `···` menu below 640px |
| Apply verification timing | `setTimeout(150ms)` after state update; wrapped in try/catch; fail-open (treats as resolved on error) |
| Brain Integrity formula feels arbitrary | `nextAction` and dimension breakdown make it explainable; score is never decorative |
| curly-quote artifacts from subagents | Post-implementation PowerShell scan on all modified files before tsc |
| ResponseReviewModal z-index conflict | Same `Z.modal = 60` + createPortal; no new z-index values |
| Schema additions break existing data | All new fields are optional with `?`; no migration; `migrateClient` handles old records |

---

## 12. Rollback Plan

- All new data is in `'war-room-signal-ledger-v1'`. Delete this key to fully restore pre-3.12J behavior.
- No existing localStorage keys are modified.
- New optional Task/Client fields cause no breakage if removed — `undefined` fields are ignored by all existing read paths.
- `isSignalSuppressed()` wraps in try/catch and returns `false` on any error (fail-open: shows all signals rather than hiding them silently).
- DataControls export includes the ledger. To clear the ledger on one device: export, delete the key from the JSON, re-import.

---

## 13. DO NOTs (permanent constraints)

- DO NOT reset localStorage
- DO NOT change any existing store key
- DO NOT auto-write without preview, Accept, and Apply
- DO NOT fake AI/API/MCP integrations
- DO NOT show Brain Integrity score on Dashboard
- DO NOT implement Calendar destination writes in 3.12J
- DO NOT make Permanent Dismiss the default reject path
- DO NOT let "Answer in Brain Update" open an empty modal
- DO NOT default task due date to "today" without Roland providing a date
- DO NOT treat `applied-still-detected` as `applied-resolved`
- DO NOT create new duplicate UUID signals for already-fingerprinted conditions
- DO NOT remove Brain Room, Learning Loop, Brain Update, or Knowledge Base
- DO NOT break DataControls backup/import/export
- DO NOT break mobile/PWA layouts

---

*Spec complete. Awaiting Roland's review before implementation planning begins.*
