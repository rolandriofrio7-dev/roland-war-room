# Sub-phase 3C — Learning Loop Signal-to-Decision Bridge Implementation Plan (REVISED)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline with checkpoints, per Roland's workflow). Steps use checkbox (`- [ ]`) syntax.
>
> **Revision note:** supersedes the first draft of this plan. `altSourceSnapshotHash` is REJECTED per Roland's Decision 1. The architecture is now canonical hash normalization via a shared pure helper, with legacy compatibility by construction. "Not useful" now requires a quick-reason choice per Decision 2.

**Goal:** Eliminate empty-modal promises; give every visible Learning Loop card a truthful outcome (exact-focused proposal link, or direct ledger-backed Mark Reviewed / Snooze / Not useful); unify source-state identity so one fingerprint has one canonical hash on every surface.

**Architecture invariant (Decision 1):** one logical signal fingerprint → one canonical normalized source snapshot → one canonical `sourceSnapshotHash` → identical lifecycle behavior on every surface.

**Source of truth:** Operating Contract `4d46de9` (§6, §14, Layer F), 3A `0c82547`, 3B `ccf4f12`. Pre-phase working commit: `ccf4f12`.

---

## 1. Revised Canonical-Hash Architecture

New pure helper module **`lib/signalSnapshot.ts`** (imports only `hashState` from `./signalLedger`; no store reads, no side effects):

```typescript
// lib/signalSnapshot.ts — canonical source-state identity for signal conditions.
// Pure functions only. One fingerprint → one canonical snapshot → one hash,
// regardless of which scanner (Brain Update or Learning Loop) computes it.
import { hashState } from './signalLedger';

/**
 * Canonical snapshot hash for single-field signal conditions.
 * The shape matches the Brain Update scanner's historical hash inputs
 * ({ currentValue, fieldName }) EXACTLY — hashState's stable stringify sorts
 * keys, so this is byte-identical to every hash scanBrain has ever produced.
 * Every existing 3A/3B ledger entry therefore remains valid by construction.
 */
export function canonicalFieldSnapshotHash(
  fieldName: string,
  currentValue: string | null | undefined,
): string {
  return hashState({ currentValue: currentValue ?? '', fieldName });
}

/**
 * Canonical state string for the knowledge needs-review condition.
 * Single template for both scanners (Brain Update also displays this string
 * as the proposal's currentValue — keep them one source).
 */
export function knowledgeReviewStateString(item: {
  confidence?: string;
  verifiedStatus?: string;
  lastReviewed?: string | null;
}): string {
  return `Confidence: ${item.confidence} | Status: ${item.verifiedStatus} | Reviewed: ${item.lastReviewed ?? 'never'}`;
}
```

Both scanners call the helper for overlapping conditions. Scanner **trigger conditions are untouched** — only hash inputs are normalized. Scanners remain read-only; no scan-time ledger writes; no new opportunities or proposals.

## 2. Why This Is Safer Than altSourceSnapshotHash

1. **One durable truth.** The ledger keeps exactly one source-state definition per fingerprint. No permanent field encoding "two scanners disagreed about what the source state is."
2. **Zero migration by construction.** The canonical shape *is* `scanBrain()`'s existing shape (`{ currentValue, fieldName }`, key-order-independent via `stableStringify`). Audit result: **every ledger entry ever written (3A/3B) came from modal decisions carrying that shape; the Learning Loop has never written an entry.** So no existing reviewed/snoozed/rejected/applied entry changes meaning. The alt-hash design would instead have grown a second truth on every cross-surface decision, forever.
3. **Fixes the latent asymmetry as a side effect.** Existing modal-decision entries now correctly suppress matching loop cards (their hashes finally agree) — the alt-hash design left that direction broken.
4. **Suppression logic untouched.** `isSignalSuppressedFromMap` is not modified at all. `lib/signalLedger.ts` is **no longer changed in 3C**.

## 3. Legacy Ledger Compatibility Strategy

Options compared per Decision 1:

| Option | Verdict |
|---|---|
| Transient legacy-hash candidates passed into suppression checks | Unnecessary — there are no loop-hash entries to be compatible with (audit: loop never wrote; modal wrote canonical-shape hashes) |
| Persisted hash-version field | Rejected — permanent complexity for a compatibility problem that does not exist |
| **Canonical shape = existing Brain Update shape (chosen)** | All existing entries valid by construction; loop-side hash changes affect only fingerprints that have never had entries |

**Explicit behavior of existing entries after 3C:** entries from 3A/3B QA (reviewed/snoozed/rejected/applied, all proposal-shaped hashes) behave identically in the modal and `scanBrain()`; additionally, for the three true-overlap conditions they now also suppress the matching Learning Loop card while the source state is unchanged — the intended invariant, gained without touching any entry. Nothing is silently invalidated. No stop condition triggered.

## 4. Exact Overlapping Conditions Affected (definitive audit)

**True overlaps — canonicalize in 3C:**

| # | Fingerprint | Loop hash today (`brainLearningLoop.ts`) | scanBrain hash today (`brainUpdate.ts:591`) | Canonical call |
|---|---|---|---|---|
| A | `client:{id}:fill-field:nextAction` | `hashState({ nextAction })` (`:263`) | `hashState({ currentValue:'', fieldName:'nextAction' })` | `canonicalFieldSnapshotHash('nextAction', c.nextAction)` |
| B | `client:{id}:overdue:nextCheckIn` | `hashState({ nextCheckIn })` (`:282`) | `hashState({ currentValue: nextCheckIn, fieldName:'nextCheckIn' })` | `canonicalFieldSnapshotHash('nextCheckIn', c.nextCheckIn)` |
| C | `knowledge:{id}:needs-review` | `hashState({ needsAction, title })` (`:151`) | `hashState({ currentValue: 'Confidence: … \| Status: … \| Reviewed: …', fieldName:'' })` | `canonicalFieldSnapshotHash('', knowledgeReviewStateString(record))` — loop looks up the knowledge record by `sourceId` (read-only) |

**False overlaps — group identity corrected in 3C (Roland's §18 Q1 decision):** `prospect:{firstId}:fill-field:nextFollowUp` and `prospect:{firstId}:overdue:nextFollowUp` are *group* conditions sharing fingerprint strings with per-record proposals. One fingerprint must represent one logical condition, so **before** decision verbs are enabled on these cards, each aggregate gets its own identity:

| Old aggregate fingerprint | New aggregate fingerprint |
|---|---|
| `prospect:{firstId}:fill-field:nextFollowUp` (`:366`) | `prospect-group:_warm:missing-follow-up` |
| `prospect:{firstId}:overdue:nextFollowUp` (`:388`) | `prospect-group:_stale:overdue-follow-up` |

Design rationale: distinct `prospect-group` sourceType because `pruneOrphanedEntries()` prunes `prospect`-type entries whose sourceId is not a live prospect record (unknown sourceTypes are never pruned); stable singleton sourceIds so group lifecycle history does not reset when membership reorders. Detection logic, counts, evidence, urgency, hash inputs, and display are unchanged; scanners stay read-only. Pre-flight verification (done): `resolveSignal()` upserts by fingerprint; `buildLedgerMap()` keys by fingerprint; entries bearing the old fp strings can only be per-record proposal decisions (cards had no write path — modal entries carry `proposalId`), so they keep governing the proposals and the new group identities start clean. These cards remain **loop-only** (no link, no proposal factory, no source-record writes); with distinct identities, the match map needs no exclusion list — collision is impossible.

All other fingerprints are single-surface (loop-only or proposal-only) — bespoke hashes stay as-is, self-consistent.

`scanBrain()`'s uniform hash line (`brainUpdate.ts:591`) switches to `canonicalFieldSnapshotHash(p.fieldName ?? '', p.currentValue)` — a **provably output-identical refactor** (same keys, same values, sorted stringify), so every proposal hash is unchanged. `scanKnowledge`'s `currentValue` template (`brainUpdate.ts:273`) is replaced by `knowledgeReviewStateString(item)` — string-identical, single source.

## 5. Exact Files/Functions Changed

| File | Change |
|---|---|
| `lib/signalSnapshot.ts` | **New** — the two pure helpers above |
| `lib/brainUpdate.ts` | `scanBrain()` hash line → helper (output-identical); `scanKnowledge()` currentValue → `knowledgeReviewStateString()`. Import added. **No condition logic, no writes, no new proposals.** |
| `lib/brainLearningLoop.ts` | Three hash lines (A `:263`, B `:282`, C `:151`) → canonical calls; `scanKnowledgeOpportunities` adds a read-only `getKnowledge()` lookup map for C with legacy-hash fallback when the record is missing; two prospect aggregate fingerprints (`:366`, `:388`) → new `prospect-group` identities per §4. **No condition logic, no writes, no new opportunities.** |
| `components/brain/SnoozeDecisionControls.tsx` | **New** — extracted 3B snooze interaction (§10) |
| `components/BrainUpdateModal.tsx` | Inline snooze row + 2 helpers → shared component (verbatim move); `focusFingerprint?: string` prop + highlight ring + scroll-into-view. **3B decision handlers untouched.** |
| `components/brain/BrainRoomShell.tsx` | Match map, focus state, three decision verbs + quick-reason row, static context + status line, small `OpportunityCard` subcomponent (`snoozeOpen`/`notUsefulOpen`/`deciding` state), header-comment correction (cards write decision records to the ledger only; Brain Update remains the only field-write surface) |

`lib/signalLedger.ts`: **not modified.** No other files without stopping for approval.

## 6. Proposal-Match and Exact-Focus Algorithm

```typescript
// BrainRoomShell — rebuilt inside refresh()
function buildMatchingProposalMap(): Map<string, BrainUpdateProposal> {
  const ledgerMap = buildLedgerMap();
  const proposals = getBrainUpdates()?.proposals ?? [];
  const map = new Map<string, BrainUpdateProposal>();
  for (const p of proposals) {
    if (p.status !== 'pending' && p.status !== 'edited') continue;
    if (!p.signalFingerprint || !p.sourceSnapshotHash) continue;
    if (isSignalSuppressedFromMap(ledgerMap, p.signalFingerprint, p.sourceSnapshotHash)) continue;
    map.set(p.signalFingerprint, p);
  }
  return map;
}
// Match: map.get(o.signalFingerprint), EXCEPT the two false-overlap prospect
// group conditionKeys, which are never linked (§4).
```

**Exact focus:** `BrainUpdateModal` gains `focusFingerprint?: string`. The list map wraps each card; the matching wrapper gets `ref={focusRef}` + `rounded-xl ring-1 ring-cyan-400/60`; a mount effect runs `focusRef.current?.scrollIntoView({ block: 'center' })`. Default tab `'pending'` already contains all matches. If the proposal is gone at mount (decided elsewhere; 3B load filter), the modal renders normally with no highlight — honest degradation. Shell: "Open matching proposal" → `setFocusFingerprint(fp); setShowUpdateModal(true)`; `handleModalClose` clears it; other open paths pass nothing.

*Honest limit (unchanged from draft):* "still valid for current source state" is approximated by store + ledger; full validity would need a re-scan, which gating must not trigger. The link always opens exactly the proposal it names.

## 7. Card Behavior Matrix

| Card state | Link | Context | Decisions |
|---|---|---|---|
| **Proposal-backed** (fingerprint ∈ match map, not false-overlap) | Primary: **"Open matching proposal"** → exact-focus | Guided question as static "Question to answer" | Mark Reviewed / Snooze / Not useful — single canonical hash now suppresses both surfaces |
| **Loop-only** (incl. the two prospect group conditions) | None — never a Brain Update link | Static question + *"No structured Brain Update proposal is available for this signal yet."* | Mark Reviewed / Snooze / Not useful |
| **No fingerprint** (defensive) | None | Static question only | None |
| **Suppressed** | — | — | Never rendered (scan-side filtering) |

## 8. Review / Snooze / Not useful Semantics

All via `resolveSignal()` — one click, one upserted entry, fingerprint identity, ledger-only writes, never `applied-resolved`, never a source-record modification:

| Verb | status | suppressMode | suppressUntil | reason |
|---|---|---|---|---|
| **Mark Reviewed** | `MARK_REVIEWED_DEFAULT[o.type]` → `reviewed-today` (task/teas/rio) / `reviewed-7days` (client/ads/knowledge) / `reviewed-until-source-changes` (response/system); defensive fallback `until-source-changes` | same mode | `computeSuppressUntil(mode)` | `"Marked reviewed via Learning Loop (<window>): <title>"` |
| **Snooze** | `snoozed` | `until-source-changes` | explicit user ISO via `explicitSuppressUntil` (3B param) | `"Snoozed via Learning Loop until <ISO>: <title>"` |
| **Not useful** | `rejected` | `until-source-changes` | — | **selected quick reason** (§9), e.g. `"Not useful — Duplicate / already handled: <title>"` |

`destination: 'reviewed'` for Reviewed, `'rejected'` for Not useful, omitted for Snooze (3B precedent). Window label shown on the Reviewed button before clicking. Cross-surface effect for true overlaps: the entry's canonical hash matches the proposal's hash → the 3B modal load filter and `scanBrain()` suppress the matching proposal — Correction C invariant satisfied with **no ledger schema change**.

## 9. Quick-Reason Interaction (Decision 2)

Clicking **Not useful** expands an inline row in the card (same pattern as the snooze row — no modal, no free text):

```
Not useful because:  [Wrong or irrelevant] [Duplicate / already handled] [Not actionable] [False positive / noise]  [Cancel]
```

- Exactly four fixed choices; **no "Later"** (Snooze owns that); no default selection — the decision cannot proceed without picking one.
- Selecting one fires the single `resolveSignal()` call with `reason: "Not useful — <choice>: <title>"`, sets `deciding`, refreshes once. The reason is stored in the existing `ResolutionLedgerEntry.reason` field — **no schema change**. (A structured reason-code field is deferred; noted in §17.)
- Cancel collapses the row with no write.

## 10. Shared Snooze Extraction Plan

Per approval: new `components/brain/SnoozeDecisionControls.tsx` owning only interaction + validation; parents own `resolveSignal()`.

- Move **verbatim** from `BrainUpdateModal.tsx`: the snooze row JSX and the two pure helpers (`snoozePresetISO`, `parseSnoozeDatetimeLocal` — exported from the new file).
- Component contract: `{ disabled?: boolean; onSnooze: (untilISO: string) => void; onCancel: () => void }`; internal state only `snoozeDatetime`. Parents keep `snoozeOpen` (mount control) + `deciding` (double-click guard).
- Pre-extraction verification (done): the row has no proposal coupling — props in, callback out; helpers are pure. The modal's one-action-one-entry, no-default-selection, past-rejection, and local-time-preview guarantees live in the moved code + parent guards, both preserved.
- **Stop condition:** if extraction turns out to need anything beyond the row + helpers, stop and report before editing.
- **The complete 3B Review/Snooze QA suite is rerun after extraction (§15).**

## 11. Data-Flow Diagram

```
refresh()
  ├─ getLearningLoopSummary()        (scan-side ledger suppression, canonical hashes for A/B/C)
  └─ buildMatchingProposalMap()      (pending/edited ∧ fingerprinted ∧ not suppressed)

card (opportunity o)
  ├─ true match?  → "Open matching proposal"
  │                  → setFocusFingerprint(fp) → modal → 3B load filter → highlight + scroll
  ├─ no match     → static question + "no structured proposal yet" status
  └─ always       → [Reviewed · <window>] [Snooze…] [Not useful…]
                       │            │            └─ quick-reason row → choice required
                       │            └─ SnoozeDecisionControls → valid future local time required
                       ▼
          resolveSignal({ fingerprint: o.signalFingerprint,
                          sourceSnapshotHash: o.sourceSnapshotHash,   ← canonical for A/B/C
                          status/mode/suppressUntil/reason per §8 })
                       ▼
          refresh() once → card gone (loop suppression) AND, for true overlaps,
          matching proposal suppressed in modal + scanBrain (same canonical hash)
```

## 12. Checkpoints

- [ ] **CP1 — Canonical helper + scanBrain identity refactor:** create `lib/signalSnapshot.ts`; switch `brainUpdate.ts:591` and the `scanKnowledge` template to the helpers. Static equivalence argument recorded (same keys/values, sorted stringify ⇒ identical hashes). → `npx.cmd tsc --noEmit` → `npm.cmd run build`.
- [ ] **CP2 — Loop canonical hashes (A/B/C):** three hash lines + knowledge record lookup with legacy fallback. → `tsc` → build → manual spot-check: decide an overlapping client proposal in the modal → Brain Room refresh → the matching loop card is now suppressed (proves unification).
- [ ] **CP3 — Snooze extraction + exact focus:** new component; modal swap + `focusFingerprint`. → `tsc` → build → modal snooze smoke-check.
- [ ] **CP4 — Brain Room bridge:** match map (with false-overlap exclusion), focus wiring, three verbs + quick-reason row, static context/status, header comment. → `tsc` → build → curly-quote scan on all six touched files → `git status --short` (only scoped files; `tsconfig.tsbuildinfo` never staged).
- [ ] **STOP for Roland's manual QA (§14 + §15). No commit.** Message after QA: `phase-3-12j-core-subphase-3c-learning-loop-signal-decision-bridge`.

## 13. Automated Checks

Per checkpoint: `npx.cmd tsc --noEmit` (zero errors), `npm.cmd run build` (clean, 24 routes), curly-quote scan (`[‘’“”]` — no matches in changed files), `git status --short` scope audit. No test framework exists; hash equivalence for CP1 is established statically (identical input objects) and behaviorally in CP2's spot-check.

## 14. Manual QA — Desktop and Mobile (one browser origin, no imports mid-test)

**Setup:** DataControls JSON export. Clear an Active client's Next Action (3B recipe) → creates true-overlap signal A on both surfaces.

1. **Link honesty:** overlap card shows "Open matching proposal"; loop-only cards (incl. prospect group cards) show static question + "no structured proposal" status; zero "Answer in Brain Update" strings anywhere.
2. **Exact focus:** link opens the modal scrolled to the highlighted matching proposal — never an unfocused list.
3. **Cross-surface suppression (card → proposal):** Mark Reviewed on the overlap card → card gone → open Brain Update → proposal absent → Re-Scan → not regenerated. Export: ONE `reviewed-7days` entry whose hash equals the proposal's canonical hash.
4. **Cross-surface suppression (modal → card):** restore + re-clear the client field (new occurrence) → Reject the proposal in the modal → Brain Room refresh → loop card also suppressed (the unification bonus).
5. **Loop-only decisions:** Reviewed (window label correct per type), Snooze (no default; past datetime rejected; exact local return preview; `snoozed` + exact `suppressUntil` in export; resurfaces after simulated expiry), Not useful (quick-reason row appears; cannot proceed without a choice; export shows `rejected` + chosen reason text; card returns only after source change).
6. **One entry per action:** rapid double-clicks → single entry per fingerprint.
7. **Honest labels:** nothing claims resolved/learned/applied/adapted.
8. **Mobile:** verbs, quick-reason row, and snooze row wrap usably at phone width; modal focus scroll works.
9. **Restore the test client field afterward.**

## 15. Full 3B Regression QA (mandatory after extraction)

In Brain Update modal, re-run the committed 3B suite: Reviewed button label shows window → one click → card disappears → banner correct → one `reviewed-*` entry; Snooze presets 1/3/7 + custom datetime-local (no default, past rejected, "returns ⟨local⟩" preview, banner shows return time) → `snoozed` + exact `suppressUntil`; re-scan suppression; expiry resurfacing; reject/apply paths unchanged; load filter still drops suppressed pending proposals on reopen.

## 16. Rollback Plan

Pre-phase commit `ccf4f12`. Rollback: `git checkout -- lib/brainUpdate.ts lib/brainLearningLoop.ts components/BrainUpdateModal.tsx components/brain/BrainRoomShell.tsx` + delete `lib/signalSnapshot.ts` and `components/brain/SnoozeDecisionControls.tsx`. No ledger schema change → no data migration in either direction; entries written during QA remain valid under old code (canonical shape = old proposal shape). Pre-QA JSON export covers data.

## 17. Included vs. Deferred

**Now:** canonical hash helper + normalization of the three true overlaps; honest link gating + exact focus; three card verbs with quick-reason on Not useful; static questions + status; snooze extraction; cross-surface suppression both directions for true overlaps.
**Deferred (named):** distinct conditionKeys for group signals (fingerprint-identity micro-phase — fixes the prospect false overlaps properly); structured reason-code field on ledger entries; Task/Knowledge destination writes (Layers C/E); question answering + context collection (Layer J); proposal factories for loop-only conditions; occurrence identity (blank→filled→blank); rejected-Restore residue.

## 18. Remaining Architecture-Changing Questions — RESOLVED

1. **False-overlap handling:** Roland decided the group conditionKey correction is NOT deferred — the narrow group identity fix ships in 3C (§4), cards stay loop-only, identities become unique before decision verbs are enabled on them.
2. **Knowledge needs-review canonical state:** Confirmed — `Confidence | Status | Reviewed` is the durable condition state; title is presentation metadata and a title edit alone does not resurface a reviewed signal.

---

*Approved for execution 2026-06-12 with the §18 decisions incorporated. Execution proceeds through CP1–CP4; stop before commit for Roland's desktop and mobile manual QA.*
