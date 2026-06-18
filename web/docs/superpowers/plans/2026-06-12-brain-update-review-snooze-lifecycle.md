# Sub-phase 3B — Brain Update Review and Snooze Lifecycle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Mark Reviewed and Snooze as truthful, distinct, ledger-backed decision verbs to the existing BrainUpdateModal, per Operating Contract Section 6.

**Architecture:** Two new decision handlers in `BrainUpdateModal.tsx` call the existing canonical `resolveSignal()` write path. `resolveSignal()` gets one backward-compatible optional parameter (`explicitSuppressUntil`) for Snooze. The `BrainUpdateStatus` union gets two additive values so the local proposal state can record the decisions truthfully. No new stores, no schema migrations, no scanner changes, no Learning Loop actions.

**Tech Stack:** Next.js 14 / React / TypeScript / Tailwind. No test framework — project QA is `npx.cmd tsc --noEmit`, `npm.cmd run build`, and manual QA per `docs/QA_SYSTEM.md` (project rules override default TDD workflow).

**Source of truth:** `docs/WAR_ROOM_OPERATING_CONTRACT.md` §6 (committed at `4d46de9`); `docs/superpowers/specs/2026-06-12-brain-kernel-lifecycle-design.md` §8. Pre-phase working commit: `4d46de9`.

---

## 1. Current-Code Inspection Findings

Inspected: `lib/signalLedger.ts`, `lib/brainUpdate.ts`, `components/BrainUpdateModal.tsx` (all at `4d46de9`).

1. **Ledger types already cover 3B.** `ResolutionStatus` includes `'reviewed-today' | 'reviewed-7days' | 'reviewed-until-source-changes' | 'snoozed'` (`lib/signalLedger.ts:47-56`). `SuppressMode` is `'today' | 'seven-days' | 'until-source-changes' | 'permanent'` (`:58-62`). **No new status or mode values are needed or allowed.**
2. **`resolveSignal()` cannot express explicit snooze times.** It computes `suppressUntil: computeSuppressUntil(suppressMode)` (`:308-312`), which only knows `today` → end of today, `seven-days` → +7 days, otherwise `undefined`. Snooze requires a user-chosen time → **a narrow backward-compatible extension is required** (Section 6 of this plan).
3. **Suppression semantics for snoozed entries** (`isSignalSuppressedFromMap`, `:224-251`): hash check runs **before** the `suppressUntil` check. So a snoozed/reviewed signal resurfaces if **either** the source data changes **or** `suppressUntil` passes. `applied-still-detected` / `applied-write-failed` are never suppressed. This satisfies "must reappear after suppressUntil if the underlying condition remains" with no logic changes. **Do not modify `isSignalSuppressedFromMap`.**
4. **`MARK_REVIEWED_DEFAULT` keys do not match `targetSystem` values.** The map (`lib/signalLedger.ts:318-327`) is keyed by Learning Loop opportunity types (`task`, `teas`, `rio`, `client`, `ads`, `knowledge`, `response`, `system`). Brain Update proposals carry `targetSystem` values `clients`, `jobs`, `knowledge`, `teas`, `rio`, `daily` (`lib/brainUpdate.ts`, scanner factories). `jobs` and `daily` have no counterpart at all. The modal therefore needs an explicit `targetSystem`-keyed map mirroring the same cadence semantics (Section 2 below). Live code values (authoritative per contract): `knowledge` → `seven-days` (the design doc's `until-source-changes` for knowledge is superseded by code).
5. **`BrainUpdateStatus` has no truthful value for these decisions.** Union is `'pending' | 'edited' | 'accepted' | 'rejected' | 'applied'` (`lib/brainUpdate.ts:26`). Patching a reviewed proposal to `'rejected'` would violate Contract §6 vocabulary. Two additive values (`'reviewed' | 'snoozed'`) are required — this is the one change outside the "likely allowed" file list, justified because the union lives in `lib/brainUpdate.ts`. It is a type-level change only: the persisted `BrainUpdateStore` shape is unchanged, all existing `===` comparisons remain valid, and the exhaustive `statusStyle: Record<BrainUpdateStatus, string>` in the modal (`BrainUpdateModal.tsx:495-501`) forces compile-time coverage of the new values.
6. **Reject is the template.** `reject()` (`BrainUpdateModal.tsx:126-142`) patches local status then calls `resolveSignal()` once, guarded by `signalFingerprint && sourceSnapshotHash`. Review/Snooze follow the identical one-action-one-entry pattern. `addLedgerEntry()` upserts by fingerprint (`signalLedger.ts:137-147`), so one action → exactly one ledger entry per fingerprint.
7. **Decision buttons** render inside `{(p.status === 'pending' || p.status === 'edited') && (...)}` (`BrainUpdateModal.tsx:579-594`). Tabs are `'all' | 'pending' | 'accepted' | 'rejected' | 'applied'` (`:68`); reviewed/snoozed proposals will appear only under **All** (no new tabs in 3B — they vanish from the list on next scan anyway via suppression). `criticalCount`/`highCount` (`:278-279`) must also exclude the new statuses.
8. **Proposals without fingerprints exist** (persisted pre-3.12J store contents). Reject silently skips the ledger for them; for Review/Snooze the buttons render **only when** `p.signalFingerprint && p.sourceSnapshotHash` so the verbs can never be lies.
9. **Known pre-existing inconsistency, out of 3B scope:** the "Restore" button on rejected proposals resets local status but leaves the `rejected` ledger entry, so the signal stays suppressed until source change. 3B does **not** add Restore for reviewed/snoozed and does not fix this. Logged as a follow-up for the Layer F phase.

---

## 2. Mark Reviewed — Exact Mapping

Keyed by `proposal.targetSystem`, mirroring `MARK_REVIEWED_DEFAULT` cadence semantics:

| targetSystem | suppressMode | ResolutionStatus | suppressUntil (computed by `computeSuppressUntil`) |
|---|---|---|---|
| `clients` | `seven-days` | `reviewed-7days` | now + 7 days |
| `jobs` | `seven-days` | `reviewed-7days` | now + 7 days (job follow-up cadence mirrors clients; no Learning Loop key exists) |
| `knowledge` | `seven-days` | `reviewed-7days` | now + 7 days (matches live `MARK_REVIEWED_DEFAULT.knowledge`) |
| `teas` | `today` | `reviewed-today` | end of today |
| `rio` | `today` | `reviewed-today` | end of today |
| `daily` | `today` | `reviewed-today` | end of today (daily blockers are day-scoped) |
| any other | `until-source-changes` | `reviewed-until-source-changes` | `undefined` (suppressed while source hash matches) |

Ledger entry: `destination: 'reviewed'`, `reason: "Marked reviewed via Brain Update (<window label>): <targetRecordLabel>"`. The button label shows the window **before** the click (Contract §6 requirement), e.g. `Reviewed · hides for 7 days`.

## 3. Snooze — Exact Mapping

| Field | Value |
|---|---|
| `status` | `'snoozed'` |
| `suppressMode` | `'until-source-changes'` (no snooze-specific mode exists and none may be invented; with `suppressUntil` set, the time check governs — see Finding 3 — and source-change resurfacing is the safe additional wake-up) |
| `suppressUntil` | **explicit user-chosen ISO timestamp**, passed via new `explicitSuppressUntil` param |
| `destination` | omitted (`'reviewed'` would mislabel it; field is optional) |
| `reason` | `"Snoozed via Brain Update until <YYYY-MM-DD>: <targetRecordLabel>"` |

Supported choices: presets **1 day / 3 days / 7 days** (now + N days) or an explicit **future date** via native `<input type="date">` (suppressed to 23:59:59 local of the chosen day). No default — a snooze with no choice is impossible by construction. Neither Review nor Snooze ever uses `applied-resolved`.

## 4–7. Interaction Design, Files, resolveSignal Extension, Keyboard/Focus/Mobile

**Interaction (minimal, inside existing card):** Two new buttons join Accept/Reject in the existing pending/edited button group, rendered only for fingerprinted proposals. `Reviewed · <window>` applies in one click (window visible in the label and a `title` tooltip stating "not resolved, not learned"). `Snooze…` toggles an inline row inside the card (no portal, no new z-layer) with the three presets, a date input (`min` = today), Set, and Cancel. After the action, the card stays visible with a passive status chip — `reviewed · until <date>` / `snoozed · until <date>` — whose date is read from the ledger via `getEntryForFingerprint()` (single source of truth, no duplicate state on the proposal).

**Files changed (exactly three):**

| File | Change |
|---|---|
| `lib/signalLedger.ts` | `resolveSignal()`: add optional `explicitSuppressUntil?: string`; `suppressUntil: explicitSuppressUntil ?? computeSuppressUntil(suppressMode)`. ~3 lines. Backward compatible — all 3A call sites unchanged. |
| `lib/brainUpdate.ts` | `BrainUpdateStatus` union += `'reviewed' | 'snoozed'`. 1 line. |
| `components/BrainUpdateModal.tsx` | Maps + helpers, `markReviewed`/`snoozeProposal` handlers, card props, buttons, snooze row, status chip, `statusStyle` entries, count-filter updates. |

**Keyboard/focus/mobile/z-layer:** All new controls are native `<button>`/`<input type="date">` — natural tab order, Enter/Space activation, native mobile date picker. The snooze row is inline flex with `flex-wrap` (wraps on mobile, consistent with existing card rows). No new portals or `Z` layer entries; the modal's existing Escape/overlay behavior is untouched.

---

## Task 1: Extend `resolveSignal()` with `explicitSuppressUntil`

**Files:**
- Modify: `lib/signalLedger.ts:341-394` (the `resolveSignal` function)

- [ ] **Step 1: Apply the edit**

Replace the params block and destructuring/return as follows (only the marked lines change):

```typescript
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
```

and in the `addLedgerEntry` call at the bottom of the function:

```typescript
    suppressUntil: explicitSuppressUntil ?? computeSuppressUntil(suppressMode),
```

- [ ] **Step 2: Verify TypeScript**

Run: `npx.cmd tsc --noEmit`
Expected: zero errors (param is optional — 3A call sites in `lib/brainUpdate.ts` and the modal compile unchanged).

---

## Task 2: Extend `BrainUpdateStatus` union

**Files:**
- Modify: `lib/brainUpdate.ts:26`

- [ ] **Step 1: Apply the edit**

```typescript
export type BrainUpdateStatus = 'pending' | 'edited' | 'accepted' | 'rejected' | 'applied' | 'reviewed' | 'snoozed';
```

- [ ] **Step 2: Verify TypeScript fails where coverage is now required**

Run: `npx.cmd tsc --noEmit`
Expected: **error** in `components/BrainUpdateModal.tsx` at the `statusStyle: Record<BrainUpdateStatus, string>` declaration (missing `reviewed`/`snoozed` keys). This confirms the compiler enforces the new states. Task 3 fixes it. If tsc reports errors in any **other** file, STOP — unexpected consumer; report before continuing.

---

## Task 3: Modal — maps, helpers, handlers, props, UI

**Files:**
- Modify: `components/BrainUpdateModal.tsx`

- [ ] **Step 1: Imports** — extend the existing import at line 24:

```typescript
import { resolveSignal, getEntryForFingerprint } from '@/lib/signalLedger';
```

- [ ] **Step 2: Review maps + snooze helpers** — insert after `SYSTEM_LABEL` (after line 66):

```typescript
// ─── Review / Snooze lifecycle maps (Sub-phase 3B) ────────────────────────────
// Keyed by proposal.targetSystem. Mirrors MARK_REVIEWED_DEFAULT cadence semantics
// (signalLedger.ts) — that map is keyed by LearningOpportunityType and has no
// entries for 'jobs'/'daily', so Brain Update keeps its own targetSystem map.

type ReviewMode = 'today' | 'seven-days' | 'until-source-changes';

const REVIEW_SUPPRESS_MODE: Record<string, ReviewMode> = {
  clients:   'seven-days',
  jobs:      'seven-days',
  knowledge: 'seven-days',
  teas:      'today',
  rio:       'today',
  daily:     'today',
};

function reviewSuppressModeFor(targetSystem: string): ReviewMode {
  return REVIEW_SUPPRESS_MODE[targetSystem] ?? 'until-source-changes';
}

const REVIEW_STATUS_FOR_MODE: Record<ReviewMode, 'reviewed-today' | 'reviewed-7days' | 'reviewed-until-source-changes'> = {
  'today':                'reviewed-today',
  'seven-days':           'reviewed-7days',
  'until-source-changes': 'reviewed-until-source-changes',
};

const REVIEW_WINDOW_LABEL: Record<ReviewMode, string> = {
  'today':                'hides until tomorrow',
  'seven-days':           'hides for 7 days',
  'until-source-changes': 'hides until source changes',
};

/** Snooze preset: now + N days, as ISO. */
function snoozePresetISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

/** Snooze to end of a local calendar day (YYYY-MM-DD from <input type="date">). */
function snoozeDateISO(ymd: string): string | null {
  const d = new Date(`${ymd}T23:59:59`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}
```

- [ ] **Step 3: Handlers** — insert after the existing `reject` callback (after line 142):

```typescript
  // Sub-phase 3B: Mark Reviewed — seen, acceptable for now. NOT resolved, NOT learned.
  // Type-aware suppression window; exactly one ledger entry via resolveSignal upsert.
  const markReviewed = useCallback((id: string) => {
    const proposal = proposals.find(x => x.id === id);
    if (!proposal?.signalFingerprint || !proposal.sourceSnapshotHash) return;
    const mode = reviewSuppressModeFor(proposal.targetSystem);
    patch(id, { status: 'reviewed' });
    resolveSignal({
      fingerprint:        proposal.signalFingerprint,
      sourceSnapshotHash: proposal.sourceSnapshotHash,
      status:             REVIEW_STATUS_FOR_MODE[mode],
      suppressMode:       mode,
      proposalId:         proposal.id,
      destination:        'reviewed',
      reason:             `Marked reviewed via Brain Update (${REVIEW_WINDOW_LABEL[mode]}): ${proposal.targetRecordLabel}`,
    });
  }, [patch, proposals]);

  // Sub-phase 3B: Snooze — hidden until an explicit user-chosen time.
  // NOT reviewed, NOT resolved, NOT learned. Resurfaces at suppressUntil or on source change.
  const snoozeProposal = useCallback((id: string, untilISO: string) => {
    const proposal = proposals.find(x => x.id === id);
    if (!proposal?.signalFingerprint || !proposal.sourceSnapshotHash) return;
    patch(id, { status: 'snoozed' });
    resolveSignal({
      fingerprint:           proposal.signalFingerprint,
      sourceSnapshotHash:    proposal.sourceSnapshotHash,
      status:                'snoozed',
      suppressMode:          'until-source-changes',
      explicitSuppressUntil: untilISO,
      proposalId:            proposal.id,
      reason:                `Snoozed via Brain Update until ${untilISO.slice(0, 10)}: ${proposal.targetRecordLabel}`,
    });
  }, [patch, proposals]);
```

- [ ] **Step 4: Wire props through to `ProposalCard`** — add to `CardProps` (after `onReject` at line 455):

```typescript
  onReviewed:    () => void;
  onSnooze:      (untilISO: string) => void;
```

destructure them in the `ProposalCard` signature (line 463-466), and pass them at the `<ProposalCard>` call site where `onReject={() => reject(p.id)}` is passed:

```tsx
  onReviewed={() => markReviewed(p.id)}
  onSnooze={(untilISO) => snoozeProposal(p.id, untilISO)}
```

- [ ] **Step 5: Card state + statusStyle** — in `ProposalCard`, add local state next to the existing `useState` block (line 467-478):

```typescript
  const [snoozeOpen, setSnoozeOpen]     = useState(false);
  const [snoozeDate, setSnoozeDate]     = useState('');
```

extend `statusStyle` (line 495-501) with:

```typescript
    reviewed: 'border-cyan-800/30 bg-cyan-500/[0.02] opacity-60',
    snoozed:  'border-slate-700/30 bg-slate-900/20 opacity-60',
```

and add the ledger-derived chip label near the other derived values (after `blockReason`, line 493):

```typescript
  // 3B status chip — suppression window read from the ledger (single source of truth)
  const ledgerEntry = (p.status === 'reviewed' || p.status === 'snoozed') && p.signalFingerprint
    ? getEntryForFingerprint(p.signalFingerprint)
    : null;
  const suppressedUntilLabel = ledgerEntry?.suppressUntil ? ledgerEntry.suppressUntil.slice(0, 10) : '';
```

- [ ] **Step 6: Buttons** — inside the existing `{(p.status === 'pending' || p.status === 'edited') && (<>...</>)}` group (lines 579-594), after the Reject button:

```tsx
              {p.signalFingerprint && p.sourceSnapshotHash && (
                <>
                  <button
                    onClick={onReviewed}
                    title={`Marks as seen — ${REVIEW_WINDOW_LABEL[reviewSuppressModeFor(p.targetSystem)]}. Not resolved, not learned.`}
                    className="px-2 py-1 rounded text-[11px] font-mono text-cyan-400/80 border border-cyan-700/40 bg-cyan-500/5 hover:bg-cyan-500/15 transition-colors"
                  >
                    Reviewed · {REVIEW_WINDOW_LABEL[reviewSuppressModeFor(p.targetSystem)]}
                  </button>
                  <button
                    onClick={() => setSnoozeOpen(v => !v)}
                    title="Hide until a time you choose. Not reviewed, not resolved, not learned."
                    className="px-2 py-1 rounded text-[11px] font-mono text-slate-400 border border-slate-700/40 hover:text-slate-200 hover:border-slate-600 transition-colors"
                  >
                    Snooze…
                  </button>
                </>
              )}
```

and add the post-decision chip alongside the existing `rejected`/`applied` blocks (after line 604):

```tsx
          {(p.status === 'reviewed' || p.status === 'snoozed') && (
            <span className="px-2 py-1 rounded text-[11px] font-mono text-slate-500 border border-slate-700/30">
              {p.status}{suppressedUntilLabel ? ` · until ${suppressedUntilLabel}` : ' · until source changes'}
            </span>
          )}
```

- [ ] **Step 7: Snooze picker row** — immediately after the Row 1 `</div>` that closes the header row (the buttons' parent), add:

```tsx
      {snoozeOpen && (p.status === 'pending' || p.status === 'edited') && (
        <div className="flex items-center gap-2 flex-wrap pt-1">
          <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">Snooze until:</span>
          {[1, 3, 7].map(d => (
            <button
              key={d}
              onClick={() => { onSnooze(snoozePresetISO(d)); setSnoozeOpen(false); }}
              className="px-2 py-1 rounded text-[11px] font-mono text-slate-400 border border-slate-700/40 hover:text-slate-200 hover:border-slate-600 transition-colors"
            >
              {d} day{d !== 1 ? 's' : ''}
            </button>
          ))}
          <input
            type="date"
            value={snoozeDate}
            min={new Date().toLocaleDateString('en-CA')}
            onChange={e => setSnoozeDate(e.target.value)}
            className="bg-[#0d1320] border border-slate-700/40 rounded px-2 py-1 text-[11px] font-mono text-slate-300"
          />
          <button
            disabled={!snoozeDate || !snoozeDateISO(snoozeDate)}
            onClick={() => {
              const iso = snoozeDateISO(snoozeDate);
              if (!iso) return;
              onSnooze(iso);
              setSnoozeOpen(false);
            }}
            className="px-2 py-1 rounded text-[11px] font-mono text-cyan-400/80 border border-cyan-700/40 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-cyan-500/10 transition-colors"
          >
            Set
          </button>
          <button
            onClick={() => setSnoozeOpen(false)}
            className="px-2 py-1 rounded text-[11px] font-mono text-slate-600 hover:text-slate-400 transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
```

- [ ] **Step 8: Count filters** — update lines 278-279 so handled proposals stop counting as open urgency:

```typescript
  const criticalCount = proposals.filter(p => p.urgency === 'critical' && p.status !== 'rejected' && p.status !== 'applied' && p.status !== 'reviewed' && p.status !== 'snoozed').length;
  const highCount     = proposals.filter(p => p.urgency === 'high'     && p.status !== 'rejected' && p.status !== 'applied' && p.status !== 'reviewed' && p.status !== 'snoozed').length;
```

Tabs are unchanged: reviewed/snoozed proposals are visible under **All** until the next scan suppresses them. No new tab in 3B.

- [ ] **Step 9: Verify TypeScript**

Run: `npx.cmd tsc --noEmit`
Expected: zero errors (the Task 2 `statusStyle` error is now resolved).

---

## Task 4: Build + curly-quote check

- [ ] **Step 1:** Run: `npm.cmd run build` — Expected: clean build, all routes generated.
- [ ] **Step 2:** Curly-quote / mojibake check on the three changed files (use Grep tool, pattern `[‘’“”]` over `components/BrainUpdateModal.tsx`, `lib/brainUpdate.ts`, `lib/signalLedger.ts`) — Expected: no matches in lines added by this phase. (Plain `·` and `—` are part of the existing design language and allowed.)
- [ ] **Step 3:** `git status --short` — Expected: exactly the three source files modified (plus generated `tsconfig.tsbuildinfo`, never staged).

---

## Task 5: Manual QA (Roland or session-driven, in the browser at /brain)

Precondition: export a DataControls JSON backup first.

- [ ] **Review flow:** open Brain Update → scan → pick a `clients` proposal → button reads `Reviewed · hides for 7 days` → click → card shows `reviewed · until <date ≈ +7d>` chip → DataControls export: `war-room-signal-ledger-v1` entry has `status: "reviewed-7days"`, `suppressMode: "seven-days"`, `suppressUntil ≈ +7 days`. Repeat with a `teas` or `daily` proposal → `reviewed-today`, `suppressUntil` = end of today.
- [ ] **Review suppression:** re-scan → reviewed proposal no longer appears in pending.
- [ ] **Review expiry:** in DevTools, edit the entry's `suppressUntil` to a past ISO → re-scan → signal resurfaces.
- [ ] **Snooze flow:** pick a proposal → Snooze… → row appears → click `3 days` → chip shows `snoozed · until <date ≈ +3d>` → export shows `status: "snoozed"`, `suppressUntil ≈ +3 days`. Repeat using the date input + Set with an explicit date → `suppressUntil` = 23:59:59 local of that date.
- [ ] **Snooze suppression + expiry:** re-scan → suppressed; set `suppressUntil` to the past → re-scan → resurfaces (condition still present).
- [ ] **Source-hash change:** review or snooze a client fill-field proposal → edit that client field in /clients → re-scan → signal resurfaces or disappears per new source state (hash changed).
- [ ] **One entry per action:** review then re-review after resurfacing → export shows ONE entry for that fingerprint (upsert), not two.
- [ ] **Honest labeling:** confirm no UI text anywhere calls a reviewed/snoozed item "resolved", "applied", "adapted", or "learned"; statuses in the export are only `reviewed-*` / `snoozed`; neither flow ever writes `applied-resolved`.
- [ ] **No-fingerprint guard:** a proposal lacking `signalFingerprint` shows no Reviewed/Snooze buttons.
- [ ] **No source writes:** confirm the client/job/etc. record fields are unchanged after Review and Snooze.
- [ ] **Mobile:** DevTools mobile view — buttons and snooze row wrap, date input usable.

---

## 8–10. Stop Conditions, Rollback, Commit Boundary

**Stop conditions (halt, report, do not commit):**
- tsc or build errors traceable outside the three scoped files.
- Any need to touch a fourth source file.
- Manual QA shows a ledger write during scan, more than one entry per action, a wrong status/suppressUntil, or a source-record write from Review/Snooze.
- Any temptation to add Learning Loop card actions, new stores, or new ResolutionStatus/SuppressMode values — out of scope by contract.

**Rollback:** pre-phase working commit is `4d46de9`. Discard with `git checkout -- components/BrainUpdateModal.tsx lib/brainUpdate.ts lib/signalLedger.ts`. No store schema or key changes → no data migration to undo; ledger entries created during QA are ordinary data covered by the pre-QA export.

**Commit boundary:** one commit after all checks pass, staging exactly the three source files (never `tsconfig.tsbuildinfo`):

```
phase-3-12j-core-subphase-3b-brain-update-review-snooze-lifecycle
```

---

## Self-Review Notes

- Spec coverage: Contract §6 Mark Reviewed (type-aware default ✓, window shown before confirmation ✓ via button label, one entry ✓), Snooze (explicit time required ✓ by construction, `suppressUntil` stored ✓, resurfaces after expiry ✓ per Finding 3, one entry ✓), neither uses `applied-resolved` ✓, scanners untouched ✓.
- Type consistency: `ReviewMode` ⊂ `SuppressMode`; `REVIEW_STATUS_FOR_MODE` values ∈ `ResolutionStatus`; `explicitSuppressUntil` name matches between Task 1 and Task 3 Step 3.
- Deviation from "likely allowed files": `lib/brainUpdate.ts` one-line union extension (Finding 5) — flagged for Roland's approval with the plan.
