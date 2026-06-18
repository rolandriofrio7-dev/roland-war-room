# Sub-phase 3D — Rejected Proposal Restore Integrity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline with checkpoints, per Roland's workflow). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Make a restored rejected proposal genuinely actionable — ledger and UI agree — while preserving the historical rejection record and enforcing the latest-action rule.

**Architecture:** Two-file change only. `lib/signalLedger.ts` gains a boolean return path from `saveLedger`/`restoreEntry`, a new `isRestoredAfterDecision` pure helper, and a unified latest-action timestamp check in `isSignalSuppressedFromMap` for both rejected and permanent-dismiss modes. `components/BrainUpdateModal.tsx` gates the UI status change on a confirmed ledger write. Rejection history is never deleted. Recurrence identity (`conditionClosedAt`, Phase 3E) is explicitly deferred.

**Source of truth:** Operating Contract `4d46de9`, 3C baseline `5d9d148`. Rollback checkpoint: `5d9d148`.

**Deferred:** Recurrence identity (blank→filled→blank cycle) is a separate future Sub-phase 3E. `conditionClosedAt` does not appear in this plan.

---

## Pre-Plan: 7 Code Facts Confirmed

| # | Fact | Code location | Finding |
|---|------|---------------|---------|
| 1 | `addLedgerEntry` replaces or merges | `signalLedger.ts:141–145` | **Replaces.** Removes old entry for fingerprint, rebuilds with `{ ...newEntry, id }`. Old `restoredAt` is not inherited. |
| 2 | New `resolveSignal` rejection always writes fresh `resolvedAt` | `signalLedger.ts:378` | **Always fresh.** `resolvedAt: new Date().toISOString()` unconditionally. |
| 3 | New rejection clears/preserves/inherits older `restoredAt` | `signalLedger.ts:141–145, 366–381` | **Clears.** `resolveSignal` does not include `restoredAt` in the entry passed to `addLedgerEntry`. The replacement entry has no `restoredAt` field. Reject 1 → Restore → Reject 2 naturally ends with no `restoredAt` — the timestamp rule evaluates correctly without extra logic. |
| 4 | `restoreEntry` changes only `restoredAt` | `signalLedger.ts:161–167` | **Only `restoredAt`.** Spread preserves `status: 'rejected'`, `resolvedAt`, `suppressMode`, `sourceSnapshotHash`, all other fields. |
| 5 | `buildLedgerMap` exposes one effective entry per fingerprint | `signalLedger.ts:215–217` | **One entry per fingerprint.** `addLedgerEntry` guarantees uniqueness. |
| 6 | DataControls merge can preserve stale `restoredAt` | `DataControls.tsx:117–121` | **Merge mode safe.** ID-based dedup — existing-ID entries are never overwritten. Stale `restoredAt` injection via merge is not possible. Replace mode restores wholesale — expected and documented behavior. |
| 7 | Ledger write failure detection | `signalLedger.ts:123–126` | **None currently.** `saveLedger` returns `void` with silent `try/catch`. Both `saveLedger` and `restoreEntry` have zero external callers. Changing their signatures to return `boolean` is safe. |

---

## Algorithm — Latest-Action Timestamp Rule

**Roland's rule:**
> A Restore overrides the current rejection only when `restoredAt` is later than `resolvedAt`.

**Why this is correct:**

```
State after Reject 1:
  resolvedAt:  T1   restoredAt: (absent)

State after Restore:
  resolvedAt:  T1   restoredAt: T2   (T2 > T1)
  → isRestoredAfterDecision returns true → NOT suppressed ✓

State after Reject 2 (resolveSignal replaces the entry):
  resolvedAt:  T3   restoredAt: (absent — new entry never includes restoredAt)
  → restoredAt missing → isRestoredAfterDecision returns false → suppressed ✓
```

The clearing in step 3 is mechanical — `addLedgerEntry` replaces the whole entry — which is why the timestamp comparison is the authoritative rule, not merely "restoredAt exists." A hypothetical imported backup carrying an old `restoredAt` with a later `resolvedAt` would be correctly identified as suppressed.

**`isRestoredAfterDecision` helper (single rule for all suppress modes):**

```typescript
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
```

**Suppression check updates — unified rule for rejected and permanent:**

```typescript
// Rejected + restored after decision → not suppressed
if (entry.status === 'rejected' && isRestoredAfterDecision(entry)) return false;

// Permanent + NOT restored after decision → suppressed
// (replaces old: entry.suppressMode === 'permanent' && !entry.restoredAt)
if (entry.suppressMode === 'permanent' && !isRestoredAfterDecision(entry)) return true;
```

The old permanent check (`!entry.restoredAt`) allowed any `restoredAt` presence — even a stale imported timestamp predating the dismissal — to un-suppress the entry. The new check requires `restoredAt > resolvedAt`. Both suppress modes now share one consistent restore rule.

**Ledger-first ordering:**
```
restoreEntry(fp) → returns boolean
  → true:  patch proposal to pending
  → false: show error notice; do NOT change UI
```

The proposal never reaches `pending` unless the ledger write is confirmed.

---

## File Structure

| File | Change type |
|------|-------------|
| `lib/signalLedger.ts` | Modify `saveLedger` (void → boolean), modify `restoreEntry` (void → boolean), add `isRestoredAfterDecision` pure helper, update `isSignalSuppressedFromMap` for rejected and permanent guards |
| `components/BrainUpdateModal.tsx` | Modify `resetStatus` callback: ledger-first ordering, failure guard, error notice; add `restoreEntry` to import |

No other files. No new stores. No localStorage key changes.

---

## Task 1: Modify `lib/signalLedger.ts`

**Files:**
- Modify: `lib/signalLedger.ts`

### Step 1.1 — Make `saveLedger` return `boolean`

- [ ] Locate `saveLedger` at line 123.

Current:
```typescript
export function saveLedger(entries: ResolutionLedgerEntry[]): void {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(LEDGER_KEY, JSON.stringify(entries)); } catch { /* */ }
}
```

Replace with:
```typescript
export function saveLedger(entries: ResolutionLedgerEntry[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(entries));
    return true;
  } catch { return false; }
}
```

- [ ] Verify: all four internal callers of `saveLedger` in `signalLedger.ts` (lines 145, 157, 166, 205) ignore the return value — no change needed at those call sites. TypeScript allows ignoring a returned value.

### Step 1.2 — Make `restoreEntry` return `boolean`

- [ ] Locate `restoreEntry` at line 161.

Current:
```typescript
export function restoreEntry(fp: string): void {
  const entries = safeRead();
  const idx = entries.findIndex(e => e.signalFingerprint === fp);
  if (idx === -1) return;
  entries[idx] = { ...entries[idx], restoredAt: new Date().toISOString() };
  saveLedger(entries);
}
```

Replace with:
```typescript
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
```

### Step 1.3 — Add `isRestoredAfterDecision` pure helper

- [ ] Add the following exported function to `lib/signalLedger.ts`, immediately before `isSignalSuppressedFromMap`.

```typescript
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
```

### Step 1.4 — Update `isSignalSuppressedFromMap` to use `isRestoredAfterDecision`

- [ ] Locate `isSignalSuppressedFromMap` at line 224.

**Guard A — Rejected + restored after decision → not suppressed**

Find the block immediately after the `applied-still-detected` / `applied-write-failed` early-return guards and before the `permanent` check. Add:

```typescript
if (entry.status === 'rejected' && isRestoredAfterDecision(entry)) return false;
```

**Guard B — Permanent + NOT restored after decision → suppressed**

Locate the existing `permanent` guard. Current form:
```typescript
if (entry.suppressMode === 'permanent' && !entry.restoredAt) return true;
```

Replace with:
```typescript
if (entry.suppressMode === 'permanent' && !isRestoredAfterDecision(entry)) return true;
```

**Semantic note:** The old check allowed any truthy `restoredAt` (even an older timestamp predating the dismissal) to un-suppress a permanently dismissed entry. The new check requires `restoredAt > resolvedAt` via the safe helper. This is a tightening — it only affects entries where `restoredAt` exists but is not actually later than `resolvedAt`, which the old code would have incorrectly un-suppressed.

- [ ] Verify: after both changes, the full guard order inside `isSignalSuppressedFromMap` is:

```
1. applied-still-detected / applied-write-failed → never suppressed
2. [NEW] rejected + isRestoredAfterDecision(entry) → not suppressed (restored)
3. permanent + !isRestoredAfterDecision(entry) → suppressed  [UPDATED — was !entry.restoredAt]
4. sourceSnapshotHash changed → not suppressed
5. suppressUntil set → time-based check
6. until-source-changes → suppressed
```

---

## Task 2: Modify `components/BrainUpdateModal.tsx`

**Files:**
- Modify: `components/BrainUpdateModal.tsx`

### Step 2.1 — Add `restoreEntry` to the signalLedger import

- [ ] Locate the existing import from `@/lib/signalLedger` (line 24):

```typescript
import { resolveSignal, buildLedgerMap, isSignalSuppressedFromMap } from '@/lib/signalLedger';
```

Replace with:
```typescript
import { resolveSignal, buildLedgerMap, isSignalSuppressedFromMap, restoreEntry } from '@/lib/signalLedger';
```

### Step 2.2 — Rewrite `resetStatus` with ledger-first ordering

- [ ] Locate `resetStatus` (lines 206–208):

Current:
```typescript
// Known limitation (documented in Sub-phase 3B, not fixed): restoring a rejected
// proposal here only resets the local status — its 'rejected' ledger entry remains
// active, so the signal stays suppressed on re-scan until the source data changes.
// Follow-up tracked for the Learning Loop decision-path phase (Layer F).
const resetStatus = useCallback((id: string) => {
  patch(id, { status: 'pending' });
}, [patch]);
```

Replace with:
```typescript
const resetStatus = useCallback((id: string) => {
  const proposal = proposals.find(x => x.id === id);
  if (!proposal) return;

  if (proposal.status === 'rejected' && proposal.signalFingerprint) {
    // Ledger write first — UI only becomes pending when the ledger confirms the restore.
    // restoreEntry stamps restoredAt; isSignalSuppressedFromMap will return false
    // only when isRestoredAfterDecision(entry) is true (latest-action rule).
    const wrote = restoreEntry(proposal.signalFingerprint);
    if (!wrote) {
      setDecisionNotice(
        'Restore failed — ledger write unsuccessful. Check browser storage limits.',
      );
      return; // do NOT change UI to pending
    }
  }

  patch(id, { status: 'pending' });
}, [patch, proposals]);
```

### Step 2.3 — Remove the stale limitation comment

- [ ] The multi-line comment above the old `resetStatus` ("Known limitation (documented in Sub-phase 3B, not fixed)…") is now resolved. Remove it entirely. No comment is added in its place — the code is self-documenting.

---

## Task 3: Automated Checks

Run both after Tasks 1 and 2 are complete. Report each result.

- [ ] **TypeScript:** `npx.cmd tsc --noEmit` — expected: zero errors
- [ ] **Build:** `npm.cmd run build` — expected: successful build, no errors
- [ ] **Curly-quote scan:** In PowerShell —
  ```powershell
  Select-String -Path "lib\signalLedger.ts","components\BrainUpdateModal.tsx" -Pattern "[''""]"
  ```
  Expected: zero matches
- [ ] **git diff --check:** `git diff --check` — expected: no whitespace errors
- [ ] **git status:** confirm only `lib/signalLedger.ts` and `components/BrainUpdateModal.tsx` are modified (plus `tsconfig.tsbuildinfo` which is never staged)

---

## Task 4: Stop for Manual QA

Do not commit until Roland confirms manual QA passes. The QA plan below defines what Roland must verify.

---

## Manual QA Plan

**Setup:** Run `npm.cmd run dev`. Open the War Room in the browser. Have at least one proposal that has a `signalFingerprint` (run a scan first if the proposal list is empty).

---

### QA-1 — Reject → Restore (same session)

1. Open Brain Update modal. Switch to Pending tab.
2. Find any pending proposal. Click **Reject**. Card moves to Rejected status.
3. Switch to Rejected tab. Find the same card. Click **Restore**.
4. **Expected:** Card immediately shows `pending` status (no delay, no error notice).
5. Switch to Pending tab.
6. **Expected:** Restored card appears in Pending.
7. Click **Re-Scan**.
8. **Expected:** The signal resurfaces in the new scan — proposal visible in Pending tab.

---

### QA-2 — Close and Reopen Modal

1. Reject a proposal.
2. Restore it (card shows pending).
3. Close the modal.
4. Reopen the modal.
5. **Expected:** The restored proposal IS visible in Pending tab. `dropLedgerSuppressed` runs on modal open — it reads the ledger, finds `isRestoredAfterDecision` returns true, returns false (not suppressed) → proposal is not filtered out.

---

### QA-3 — Re-Scan After Restore

1. Reject a proposal.
2. Restore it.
3. Click **Re-Scan** (do NOT close the modal first).
4. **Expected:** The signal appears in scan results. The ledger entry has `restoredAt > resolvedAt` so `isRestoredAfterDecision` returns true → scan does not suppress it.

---

### QA-4 — Restore → Accept → Apply

1. Reject a fill-field proposal (e.g. client nextAction).
2. Restore it.
3. Verify it shows as pending.
4. Edit the proposed value to a real, valid value.
5. Click **Accept**.
6. Click **Apply Accepted**.
7. **Expected:** Apply succeeds. Applied tab shows the proposal. The ledger upserts to `applied-resolved` — this replaces the old `rejected` entry, clearing `restoredAt` and writing fresh `resolvedAt` with new status.
8. Export full backup JSON. Find `war-room-signal-ledger-v1`. Find the entry for that fingerprint.
9. **Expected:** `{ "status": "applied-resolved", ... }` — no `restoredAt` field.

---

### QA-5 — Restore → Reject Again (mandatory latest-action rule)

1. Reject a proposal. Note the card goes to Rejected.
2. Restore it (card goes to Pending).
3. Reject it again by clicking **Reject** on the same card.
4. Close the modal.
5. Reopen the modal.
6. **Expected:** The proposal is NOT visible in Pending. It is correctly filtered by `dropLedgerSuppressed` — the new rejection wrote a fresh `resolvedAt` and cleared `restoredAt` (replacement entry). `isRestoredAfterDecision` returns false → suppressed.
7. Export backup JSON. Find the ledger entry for that fingerprint.
8. **Expected:** `{ "status": "rejected", "resolvedAt": "[latest ISO]" }` with NO `restoredAt` field.

---

### QA-6 — Rapid Restore Clicks

1. Reject a proposal.
2. Switch to Rejected tab.
3. Click **Restore** rapidly 3–4 times.
4. **Expected:** No crash. Card shows pending once. No error notice. Multiple `restoreEntry` calls are idempotent — each stamps `restoredAt` with the latest timestamp. Final `restoredAt` is the most recent. No duplicate ledger entries (one entry per fingerprint).

---

### QA-7 — Failed Ledger Write (simulation)

*Simulating localStorage failure in browser DevTools:*
1. Open DevTools → Application → Storage → Local Storage.
2. Note current localStorage usage.
3. This test is conceptual — directly simulating a quota error in-browser requires JS override. Instead: verify the code path exists by reading the `resetStatus` function in DevTools Sources and confirming the `if (!wrote) { setDecisionNotice(…); return; }` branch is present.
4. **Alternative verification:** Search the built output for the failure message string: `'Restore failed — ledger write unsuccessful.'` — confirms the branch compiled into the bundle.

---

### QA-8 — Export / Import Cycle

1. Reject a proposal.
2. Restore it (card shows pending).
3. Export a backup JSON. Open the file.
4. Find `war-room-signal-ledger-v1` → find the entry for the restored fingerprint.
5. **Expected:** Entry has `"status": "rejected"` AND `"restoredAt": "[ISO timestamp later than resolvedAt]"`. Rejection history preserved, restoration timestamped.
6. In a second browser profile (or incognito), open the War Room, import the backup in **merge** mode.
7. Open Brain Update modal.
8. **Expected:** The restored proposal is visible as pending (the imported entry has `restoredAt > resolvedAt` → `isRestoredAfterDecision` returns true → not suppressed).
9. Import the same backup in **replace** mode on the same profile.
10. **Expected:** Same behavior — entry's `restoredAt > resolvedAt` → not suppressed.

---

### QA-9 — 3B / 3C Regressions

Verify that Sub-phase 3B and 3C behavior is unchanged:

- [ ] **Mark Reviewed** on a pending proposal → proposal removed from pending view → re-scan suppresses it. No change.
- [ ] **Snooze** on a pending proposal → proposal removed → re-scan suppresses within window. No change.
- [ ] **Not useful** on a Learning Loop card → card disappears → Learning Loop refresh suppresses it. No change.
- [ ] **Exact-focus link** from a Learning Loop card to a matching proposal → modal opens on the correct card. No change.
- [ ] **Apply** on an accepted proposal → ledger writes `applied-resolved`. No change.
- [ ] **Reject** (standard, no restore) → proposal suppressed on re-scan. No change.
- [ ] Opening Brain Update modal with `focusFingerprint` → correct card highlighted and scrolled into view. No change.
- [ ] **Permanent-dismiss** on a signal → stays suppressed on re-scan. No change (permanent + `isRestoredAfterDecision` returns false because `restoredAt` is absent → still suppressed).

---

### QA-T — `isRestoredAfterDecision` Timestamp Edge Cases

These are deterministic helper-logic cases. Verify by reading the compiled source in DevTools Sources, or by opening DevTools Console and running the inline test script below.

| Case | `restoredAt` | `resolvedAt` | Expected helper result | Suppressed? |
|------|-------------|--------------|------------------------|-------------|
| T-1 | absent (undefined) | valid ISO | `false` — missing field guard | yes |
| T-2 | valid ISO (later) | absent (undefined) | `false` — missing field guard | yes |
| T-3 | absent | absent | `false` — missing field guard | yes |
| T-4 | `"not-a-date"` (invalid string) | valid ISO | `false` — `Date.parse` returns NaN, not finite | yes |
| T-5 | valid ISO | `"garbage"` (invalid string) | `false` — `Date.parse` returns NaN, not finite | yes |
| T-6 | `"2026-06-12T10:00:00.000Z"` | `"2026-06-12T10:00:00.000Z"` (equal timestamps) | `false` — not strictly later | yes |
| T-7 | `"2026-06-10T08:00:00.000Z"` | `"2026-06-12T10:00:00.000Z"` (restored before resolved) | `false` — stale import scenario | yes |
| T-8 | `"2026-06-12T11:00:00.000Z"` | `"2026-06-12T10:00:00.000Z"` (restored after resolved) | `true` — happy path | no |
| T-9 | `"1970-01-01T00:00:00.000Z"` (Unix epoch) | `"2026-06-12T10:00:00.000Z"` | `false` — epoch predates decision | yes |

**Console verification script** (run in DevTools Console after `npm run dev`):

```javascript
// Inline re-implementation of the helper for console verification.
// Confirms the logic produces correct outputs for all 9 edge cases.
function isRestoredAfterDecision(entry) {
  if (!entry.restoredAt || !entry.resolvedAt) return false;
  const restoredTime = Date.parse(entry.restoredAt);
  const resolvedTime = Date.parse(entry.resolvedAt);
  return Number.isFinite(restoredTime) && Number.isFinite(resolvedTime) && restoredTime > resolvedTime;
}
const resolved = '2026-06-12T10:00:00.000Z';
console.assert(isRestoredAfterDecision({ restoredAt: undefined, resolvedAt: resolved }) === false, 'T-1 fail');
console.assert(isRestoredAfterDecision({ restoredAt: '2026-06-12T11:00:00.000Z', resolvedAt: undefined }) === false, 'T-2 fail');
console.assert(isRestoredAfterDecision({ restoredAt: undefined, resolvedAt: undefined }) === false, 'T-3 fail');
console.assert(isRestoredAfterDecision({ restoredAt: 'not-a-date', resolvedAt: resolved }) === false, 'T-4 fail');
console.assert(isRestoredAfterDecision({ restoredAt: '2026-06-12T11:00:00.000Z', resolvedAt: 'garbage' }) === false, 'T-5 fail');
console.assert(isRestoredAfterDecision({ restoredAt: resolved, resolvedAt: resolved }) === false, 'T-6 fail');
console.assert(isRestoredAfterDecision({ restoredAt: '2026-06-10T08:00:00.000Z', resolvedAt: resolved }) === false, 'T-7 fail');
console.assert(isRestoredAfterDecision({ restoredAt: '2026-06-12T11:00:00.000Z', resolvedAt: resolved }) === true, 'T-8 fail');
console.assert(isRestoredAfterDecision({ restoredAt: '1970-01-01T00:00:00.000Z', resolvedAt: resolved }) === false, 'T-9 fail');
console.log('QA-T: all 9 timestamp edge cases passed');
```

---

## Commit

After Roland confirms manual QA passes, stage exactly these two files:

```powershell
git add lib/signalLedger.ts components/BrainUpdateModal.tsx
```

Commit message:
```
phase-3-12j-core-subphase-3d-rejected-proposal-restore-integrity
```

Do NOT stage `tsconfig.tsbuildinfo`. Confirm `git status` is clean after commit except for `tsconfig.tsbuildinfo`.

---

## Rollback

If any automated check or manual QA fails:

```powershell
git checkout 5d9d148 -- lib/signalLedger.ts components/BrainUpdateModal.tsx
```

No localStorage migration needed. The `restoredAt` timestamps that may have been written to the ledger during testing are harmless — old code ignores them (filtered by the `suppressMode === 'permanent'` and `status === 'rejected'` checks, not present in new entries).

---

## Deferred: Recurrence Identity

Sub-phase 3E addresses the blank→filled→blank cycle where a new occurrence with the same source hash is incorrectly suppressed by an older decision. The field `conditionClosedAt` and any associated verifier are **not part of this plan**. This plan makes no claim about recurrence behavior.

---

## Scope Confirmation

| Change | Included | File |
|--------|----------|------|
| `saveLedger` returns `boolean` | Yes | `lib/signalLedger.ts` |
| `restoreEntry` returns `boolean` | Yes | `lib/signalLedger.ts` |
| `isRestoredAfterDecision` pure helper | Yes | `lib/signalLedger.ts` |
| Latest-action check for rejected entries in `isSignalSuppressedFromMap` | Yes | `lib/signalLedger.ts` |
| Unified restore check for permanent-dismiss entries using same helper | Yes | `lib/signalLedger.ts` |
| Ledger-first `resetStatus` with failure guard | Yes | `components/BrainUpdateModal.tsx` |
| `restoreEntry` added to import | Yes | `components/BrainUpdateModal.tsx` |
| Stale limitation comment removed | Yes | `components/BrainUpdateModal.tsx` |
| Any other file | No | — |
| New localStorage key or schema | No | — |
| `conditionClosedAt` or Phase 3E logic | No | — |
| Learning Loop Restore path | No | — |
