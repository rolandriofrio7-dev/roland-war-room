# Brain Kernel Lifecycle Contract — Phase 3.12J-Core
**Date:** 2026-06-12
**Phase:** 3.12J-Core
**Status:** Design approved, implementation pending
**Scope:** Brain Update proposal decision lifecycle + canonical BrainSignal contract

---

## 1. Purpose

This document defines the Brain Kernel Lifecycle Contract for the Roland War Room. It specifies how raw store data becomes a surfaced signal, how Roland resolves that signal, and how the system records and suppresses it on re-scan.

The goal is not more UI. The goal is a brain layer that actually learns: fewer repeated alerts, every surfaced signal having a destination or a question, and resolved signals not looping.

This design covers Sub-phase 3A scope only. Known deferred loops are explicitly called out in Section 10.

---

## 2. Brain Kernel Architecture

The brain layer has four surfaces with distinct responsibilities. These must not collapse into each other.

| Surface | Role |
|---------|------|
| **Learning Loop** | Internal scanner engine. Generates `LearningOpportunity[]`. Mostly invisible to Roland for now. Powers Brain Update and Jarvis. |
| **Brain Update** | Approval and write surface. Roland reviews proposals, applies field writes, rejects, reviews, or snoozes. The only write-approval surface in 3A. |
| **Jarvis** | Question and command surface. Asks clarifying questions, provides best-guess next actions, collects context. Can express uncertainty. |
| **Brain Room** | Health, status, and debug surface. Shows signal ledger state, scan health, suppressed signals, and low-confidence items for review. |
| **Dashboard** | Execution load. Shows today's priorities and active work. Not a brain integrity surface — does not surface brain signals or ledger state. |

### Architecture rule
Do not route brain signals directly to the Dashboard as alerts. Brain signals flow: Learning Loop → Brain Update (for approval) or Jarvis (for questions). Brain Room shows the health state. Dashboard shows the execution result.

---

## 3. Brain Mode Inference

The brain infers its current operating mode from the **Daily Log** by default. It does not maintain a disconnected mode toggle.

**Supported modes:**

| Mode | Description |
|------|-------------|
| `personal` | TEAS, nursing applications, health, gym, personal life |
| `client-operator` | Meta ads, client campaign work, CRM follow-up, client communication |
| `study` | TEAS prep, nursing coursework, certification |
| `creative` | Stranded brand, content editing, AE/Blender projects |
| `balanced` | Mixed day — no single dominant lane |

**Mode inference rules:**
- If the Daily Log has a declared primary mission, use it to infer mode.
- If no Daily Log exists for today, default to `balanced`.
- If Roland manually switches mode later, the Daily Log or context record must reflect that change. A manual mode switch that does not update the context record creates an unexplainable system state — this is prohibited.

**Mode effects in 3A:** Mode does not change which signals are scanned. Mode affects signal priority ordering and which destination suggestions are surfaced first. Full mode-aware routing is deferred beyond 3A.

---

## 4. Brain Kernel Lifecycle Contract

This is the canonical flow every signal must follow. No signal exits the lifecycle without a destination or a question.

```
Raw stores
  → Brain Kernel scan (Learning Loop scanners)
    → BrainSignal (canonical object with fingerprint + hash)
      → Classification (confidence tier, source type, category)
        → Destination proposal (or clarifying question if destination is unclear)
          → User decision (Apply / Reject / Review / Snooze)
            → Approved write to source record (if apply)
              → Resolution ledger write (resolveSignal)
                → Re-scan: suppressed until condition clears or time expires
```

**Invariants:**
- Every signal must have `signalFingerprint` and `sourceSnapshotHash` before reaching the user.
- Every user decision must write a `ResolutionLedgerEntry` via `resolveSignal()`.
- No signal may write to the ledger during the scan phase — only during the decision phase.
- No signal loops forever after being resolved.

---

## 5. Canonical BrainSignal Shape

`lib/brainSignal.ts` defines this contract. It is types-only: no runtime code, no side effects, no imports from other `lib/` files, no scanner rewrites.

```typescript
// lib/brainSignal.ts — types only

export type BrainMode =
  | 'personal'
  | 'client-operator'
  | 'study'
  | 'creative'
  | 'balanced';

export type SignalConfidenceTier =
  | 'high'        // structured data, verified source, clear condition
  | 'medium'      // partial data, inferred condition, or mixed sources
  | 'low'         // subjective source, missing fields, or ambiguous condition
  | 'unknown';    // source could not be evaluated — requires context question

export type SignalDestination =
  | 'task'
  | 'knowledge-rule'
  | 'knowledge-fact'
  | 'knowledge-decision'
  | 'knowledge-preference'
  | 'knowledge-playbook'
  | 'client-field'
  | 'ads-insight'
  | 'crm-follow-up'
  | 'reviewed'
  | 'rejected'
  | 'calendar-item';   // deferred — do not wire Calendar writes in 3A

export type DelegationOwner =
  | 'roland'     // Roland decides and acts
  | 'ai'         // AI can act with Roland's approval
  | 'system'     // system writes automatically after approval
  | 'agent';     // future autonomous agent — not active in 3A

export type KnowledgeSubType =
  | 'rule'
  | 'fact'
  | 'decision'
  | 'preference'
  | 'playbook';

export interface BrainSignal {
  // Identity
  signalFingerprint: string;          // {sourceType}:{sourceId}:{conditionKey}
  sourceType: string;                 // 'client' | 'task' | 'teas' | 'knowledge' | etc.
  sourceId: string;                   // ID of the originating record
  sourceSnapshotHash: string;         // djb2 hash of condition-relevant source fields

  // Classification
  system: string;                     // 'clients' | 'tasks' | 'teas' | 'knowledge' | etc.
  category: string;                   // human-readable category label
  confidenceTier: SignalConfidenceTier;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'informational';

  // Content
  reason: string;                     // why this signal was generated (internal)
  humanReadableSummary: string;       // what to show Roland
  evidence?: string[];                // source excerpts or data points that triggered it

  // Routing
  suggestedDestinations: SignalDestination[];
  availableDecisions: Array<'apply' | 'reject' | 'review' | 'snooze' | 'ask-question'>;
  delegationOwner: DelegationOwner;
  nextQuestion?: string;              // clarifying question if context is missing

  // Resolution state (read from ledger at scan time — not written during scan)
  resolutionState?: {
    status: string;                   // mirrors ResolutionStatus from signalLedger.ts
    resolvedAt: string;
    suppressUntil?: string;
  };
}
```

**Implementation note:** `BrainUpdateProposal` and `LearningOpportunity` are not replaced in 3A. They already carry `signalFingerprint` and `sourceSnapshotHash` from Sub-phase 2. The `BrainSignal` type is the target contract for future adapter layers. Existing types do not need to migrate in 3A.

---

## 6. Signal Confidence Tiers

Source-specific confidence must be assigned at scan time, not assumed.

| Source | Confidence tier | Rationale |
|--------|----------------|-----------|
| Ad metrics CSV | `medium` | Structured but may be missing attribution, field gaps common |
| Daily Log | `medium` | High personal context, subjective, can be stale |
| AI Responses | `low` | Must be reviewed before becoming knowledge — not automatically trusted |
| Tasks | `medium` | Execution state, not ground truth |
| Knowledge entries | `medium` to `high` | Depends on `canGuideJarvis` flag and freshness |
| Client records | `medium` | CRM data often partially filled |
| TEAS records | `high` | Structured lesson/progress data |

**Low-confidence signal behavior:**
- Show as low-confidence with a visible confidence indicator.
- Attach a clarifying `nextQuestion` to collect missing context.
- Do not surface as urgent alerts.
- Do not hide completely.
- In Brain Room: can be collapsed by default, expandable on demand.

---

## 7. Signal Response Style

Every signal surfaced in Brain Update must have one of the following:

**Pattern A — Clear destination, single question:**
The signal maps to one obvious destination. Show the destination and ask one best question to confirm or refine the action.

Example: "Client X has no next action. Should I set it to 'Follow up by email this week'? [Apply / Edit / Reject]"

**Pattern B — Ambiguous destination, multiple options:**
The signal could route to task, knowledge, CRM follow-up, ads insight, or calendar. Show destination options and ask which fits.

Example: "Alex campaign stalled for 7 days. Route this as: [Open Task / Ads Insight / CRM Follow-up / Snooze 7 days]"

**Pattern C — Missing context, question first:**
Source data is incomplete or confidence is too low to propose a destination. Ask a clarifying question before showing options.

Example: "Jarvis needs more context: When did you last speak with this client? [I'll enter a note / Skip for now]"

**Invariant:** No signal without either a destination or a question. Blank surfacing (signal card with no action or question) is a product defect.

---

## 8. Decision Actions and Ledger Behavior

All ledger writes go through a single exported function: `resolveSignal()` in `lib/signalLedger.ts`. No other function calls `addLedgerEntry()` directly for lifecycle decisions.

The existing `ResolutionStatus` and `SuppressMode` types in `lib/signalLedger.ts` already cover all 3A decision paths:

```
ResolutionStatus:
  'applied-resolved'              — applied and scanner would no longer detect the issue
  'applied-still-detected'        — applied but scanner still detects the condition
  'applied-write-failed'          — apply ran but the field did not actually change
  'rejected'                      — user marked not useful for this source state
  'reviewed-today'                — suppress until midnight tonight
  'reviewed-7days'                — suppress for 7 days
  'snoozed'                       — suppress until suppressUntil timestamp

SuppressMode:
  'today'                         — used with reviewed-today
  'seven-days'                    — used with reviewed-7days
  'until-source-changes'          — used with rejected, applied-resolved
  'permanent'                     — advanced only, not surfaced in 3A UI
```

No new status or mode values need to be invented for 3A. If a new value is needed later, it must be added intentionally to the type definition first — never as a raw string in calling code.

### Decision behavior

**Apply (write succeeds, condition gone):**
- Source record field is updated via existing `applyAcceptedProposals()`.
- `resolveSignal()` called with `status: 'applied-resolved'`, `suppressMode: 'until-source-changes'`.
- Signal suppressed until source data hash changes.
- Ledger entry replaces any previous entry for this fingerprint (upsert by fingerprint — existing `addLedgerEntry()` behavior).

**Apply (write succeeds, scanner still detects issue):**
- Source record field is updated.
- `resolveSignal()` called with `status: 'applied-still-detected'`, `suppressMode: 'until-source-changes'`.
- Signal is **not suppressed** — `isSignalSuppressedFromMap` always returns false for `applied-still-detected`.
- On next scan, signal resurfaces with the same fingerprint.
- UI should show one stable follow-up card, not create a duplicate. The fingerprint ensures uniqueness.

**Apply (write ran, field did not change):**
- `resolveSignal()` called with `status: 'applied-write-failed'`.
- Signal is never suppressed — `isSignalSuppressedFromMap` always returns false for `applied-write-failed`.
- Signal resurfaces on next scan as an unresolved issue requiring attention.

**Reject:**
- No write to source record.
- `resolveSignal()` called with `status: 'rejected'`, `suppressMode: 'until-source-changes'`.
- Signal suppressed until source data hash changes.
- If source data changes (e.g., someone edits the client record), signal resurfaces naturally on next scan.

**Review / Snooze:**
- No write to source record.
- `suppressMode` selected using `MARK_REVIEWED_DEFAULT[targetSystem]`:
  - `client`, `ads`: `seven-days` → `status: 'reviewed-7days'`
  - `task`, `teas`, `rio`: `today` → `status: 'reviewed-today'`
  - `response`, `knowledge`: `until-source-changes` → `status: 'reviewed-until-source-changes'`
- `resolveSignal()` called with appropriate status and mode.
- `suppressUntil` set via `computeSuppressUntil(mode)`.
- Signal suppressed for the window, then resurfaces automatically.

---

## 9. The 4D Framework as Brain Lifecycle Stages

The 4D framework maps directly onto the brain lifecycle stages. This is not metaphorical — it is the operating logic.

| Stage | 4D | Brain Kernel meaning |
|-------|----|---------------------|
| Scan | **Description** | What raw data exists? What context is missing? What fields are incomplete? |
| Classification | **Discernment** | Is this signal useful, noisy, risky, stale, or high confidence? What is the right destination? |
| Decision | **Delegation** | Who owns the next step — Roland, AI, system, or a future agent? |
| Resolution | **Diligence** | Was the decision verified, correctly applied, suppressed, or scheduled? Did the source change? |

A signal that cannot answer all four questions has an incomplete lifecycle. It must be held in Brain Room as a low-confidence item with a `nextQuestion` until the missing context is collected.

---

## 10. What Sub-phase 3A Fixes

Sub-phase 3A fixes the decision → ledger write path for **Brain Update proposals only**.

After 3A, the following signals will stop looping after Roland makes a decision:
- Any signal surfaced as a `BrainUpdateProposal` that Roland applies, rejects, reviews, or snoozes through `BrainUpdateModal`
- The suppression logic from Sub-phase 2 is already wired — 3A feeds it by writing ledger entries

This covers the primary user-facing signal loop visible today.

---

## 11. Known Deferred Loops (Not Fixed by 3A)

**Learning Loop-only signals** — `LearningOpportunity` items that are generated by the Learning Loop scanner but do not map to a `BrainUpdateProposal` — will continue to resurface after 3A. These include:

- Group-level pattern detections ("3 clients with no next action")
- Signals where the scanner produces an opportunity but no Brain Update proposal factory picks it up
- Signals that require Jarvis interaction rather than a field write

This is a **documented known deferred state**, not a bug. A later sub-phase (Sub-phase 4 or 5) will wire a decision path for Learning Loop-only signals using the same `resolveSignal()` contract.

**Do not claim Sub-phase 3A stops every loop globally.** It stops Brain Update proposal loops. Learning Loop-only loops remain.

---

## 12. Knowledge Sub-type Architecture

Knowledge entries can be classified internally into sub-types. This is useful for Jarvis reasoning, destination routing, signal confidence, and future War Room Builder architecture. It does not require visible UI changes to the Knowledge page now.

| Sub-type | Description | Brain use |
|----------|-------------|-----------|
| `rule` | A constraint or operating principle ("Never approve a campaign without a pixel check") | Jarvis can cite rules to block or warn |
| `fact` | A verified fact about a client, campaign, or context | Jarvis uses facts as context for answers |
| `decision` | A logged choice Roland made and why | Prevents re-litigating the same decision |
| `preference` | A style, tone, or workflow preference | Personalizes Jarvis responses and suggestions |
| `playbook` | A repeatable process ("Standard client onboarding steps") | Jarvis can surface and walk through playbooks |

**UI rule for 3A and beyond:** The visible Knowledge page stays simple. Sub-types are backend-only categorization unless Roland explicitly approves a sub-type filter UI.

---

## 13. CRM Priority Order

For the CRM layer, the brain should prioritize these signal categories in order:

1. Client campaign performance — stale, no update, no next check-in
2. Lead generation — new leads without a follow-up action
3. Lead follow-up — overdue follow-up dates
4. Support issues — open action items, unresolved responses

Feedback and testimonials are deferred unless useful as a knowledge fact source for Jarvis advice or client proof.

---

## 14. Jarvis Uncertainty

Jarvis is allowed to express uncertainty. This is a feature, not a defect.

**Uncertainty as context collection:**
When Jarvis lacks sufficient context to answer or recommend, it should say so explicitly and ask one focused clarifying question. The answer becomes a signal or a context update in the Daily Log or Knowledge.

**Acceptable Jarvis uncertainty patterns:**
- "I need more context before I can help with this." → follows with one question
- "Based on what I know, my best guess is X — but this is low confidence. Want me to check something first?"

**Prohibited Jarvis patterns:**
- Pretending certainty when data is missing
- Surfacing a recommendation with no basis and no confidence signal
- Hiding uncertainty to appear more capable

**Uncertainty confidence tier:** Jarvis uncertainty maps to `confidenceTier: 'low'` or `'unknown'` on the underlying signal. These should be shown in Brain Room for review, not surfaced as urgent alerts.

---

## 15. Sub-phase 3A Implementation Scope

### Files to create
| File | Change |
|------|--------|
| `lib/brainSignal.ts` | New — types only, no runtime code, no imports from other lib files |

### Files to modify
| File | Change |
|------|--------|
| `lib/signalLedger.ts` | Add `resolveSignal()` exported helper (~20 lines) |
| `lib/brainUpdate.ts` | Call `resolveSignal()` in apply path after successful/failed write (~10 lines) |
| `components/BrainUpdateModal.tsx` | Call `resolveSignal()` on reject and review/snooze actions (~10–15 lines) |

### Files explicitly not touched in 3A
- `lib/brainLearningLoop.ts`
- `lib/brainIndex.ts`
- `lib/brainMapData.ts`
- `components/Jarvis/`
- `components/BrainRoom/`
- `components/Dashboard/`
- Any Calendar, Ads, or TEAS write paths

### Implementation order
1. Define `lib/brainSignal.ts` (types only)
2. Add `resolveSignal()` to `lib/signalLedger.ts`
3. Wire apply path in `lib/brainUpdate.ts`
4. Wire reject / review / snooze in `components/BrainUpdateModal.tsx`

---

## 16. Sub-phase 3A Stop Points and QA

**Stop 1 — After `lib/brainSignal.ts`:**
- `npx tsc --noEmit` — zero errors
- File has zero imports from other `lib/` files
- No runtime behavior change — this is types only

**Stop 2 — After `resolveSignal()` in `lib/signalLedger.ts`:**
- `npx tsc --noEmit` — zero errors
- `resolveSignal` exported but not yet called by anything
- Ledger still empty, no behavior change

**Stop 3 — After apply path wired in `lib/brainUpdate.ts`:**
- `npx tsc --noEmit` — zero errors
- Manual QA: apply a Brain Update proposal → export JSON via DataControls → confirm `war-room-signal-ledger-v1` has one entry with correct fingerprint, status, and hash
- Manual QA: re-open Brain Update, confirm applied signal no longer appears in proposal list

**Stop 4 — After reject and review/snooze wired in `components/BrainUpdateModal.tsx`:**
- `npx tsc --noEmit` — zero errors
- `npm run build` — clean build
- Manual QA: reject a proposal → re-scan → confirm suppressed
- Manual QA: change source data for that record → re-scan → confirm signal resurfaces
- Manual QA: review/snooze a proposal → re-scan → confirm suppressed for that window
- Manual QA: DataControls export shows populated `war-room-signal-ledger-v1` array
- `git status` — only expected files changed

---

## 17. Architecture Safety — War Room Builder

The `resolveSignal()` function is pure data. It writes to a flat `ResolutionLedgerEntry[]` identified by stable fingerprints. DataControls exports and imports this correctly.

Any future War Room Builder user's signal system is compatible with this contract as long as each signal produces a `signalFingerprint` (format: `{sourceType}:{sourceId}:{conditionKey}`) and a `sourceSnapshotHash`. The suppression and resolution logic is the same regardless of which module the signal came from.

No self-modifying code. No autonomous agents. No uncontrolled writes. Every write goes through `resolveSignal()`, which is a named, auditable function Roland approved. The blast radius of any decision is one fingerprint entry in a flat array.

---

## 18. What Is Deferred Beyond 3A

| Feature | Deferred to |
|---------|-------------|
| Learning Loop card UI actions with ledger writes | Sub-phase 4 |
| `resolutionState` shown on signal cards ("previously rejected" badge) | Sub-phase 4 |
| Jarvis wired to read ledger for context | Sub-phase 4+ |
| `nextQuestion` flow and context collection | Sub-phase 4+ |
| Full BrainSignal adapter for `LearningOpportunity` | Sub-phase 4+ |
| Full BrainSignal adapter for `BrainUpdateProposal` | Sub-phase 4+ |
| Brain Room ledger debug view | Sub-phase 4+ |
| Mode-aware signal priority ordering | Sub-phase 4+ |
| Low-confidence item collapsible view in Brain Room | Sub-phase 4+ |
| CRM follow-up signal routing | Sub-phase 5+ |
| Destination routing for task, knowledge-rule, ads-insight | Sub-phase 5+ |
| Calendar writes | Explicitly deferred, no target sub-phase yet |
| Autonomous scan agents | Explicitly deferred, no target sub-phase yet |

---

*End of Phase 3.12J-Core design document.*
