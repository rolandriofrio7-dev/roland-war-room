# War Room Operating Contract

**Date:** 2026-06-12
**Status:** Governing document — approved architecture with Roland's required revisions incorporated
**Governs:** Brain Kernel, Jarvis, modules, surfaces, permissions, task lifecycle, knowledge, verification, future agents, and the War Room Builder product tracks
**Related:** `docs/superpowers/specs/2026-06-12-brain-kernel-lifecycle-design.md` (Phase 3.12J-Core design, committed at 592191f; Sub-phase 3A committed at 0c82547), `docs/PROJECT_FACTORY.md`, `docs/CLAUDE_OPERATOR_RULES.md`, `docs/ai-fluency/ROLAND_AI_FLUENCY_DOCTRINE.md`

This document is normative. When an implementation phase conflicts with this contract, either the implementation is wrong or this contract must be amended first (see Section 17). Where this contract describes existing code, the code in `lib/signalLedger.ts` is authoritative for exact type values.

---

## 1. Purpose and Product Tracks

War Room is one Brain Kernel lifecycle expressed through multiple surfaces — not a collection of disconnected UI panels. It must ultimately function as:

- a warning system
- a planning system
- a memory-quality system
- an operator coach
- a CRM system covering campaign performance, lead generation, lead follow-up, support, and feedback
- a personal operating system across tasks, calendar, TEAS/nursing, jobs, clients, ads, and creative work

**Current priority:** build Track 1 into a reliable operational system before any other track.

| Track | Product | Status |
|-------|---------|--------|
| **1** | Roland Personal War Room — a working personal and professional command system | Active — current priority |
| **2** | Configurable War Room Builder — new users answer onboarding questions and receive modules through safe configuration | Future — design only |
| **3** | AI-Assisted Module Generator — AI proposes and generates specialized modules in isolated, testable workspaces with preview, QA, rollback, and user approval | Future — design only |
| **4** | Hosted/mobile building environment — a paid product for safely creating or modifying War Rooms from a phone or browser. Requires hosted environments, authentication, isolation, version control, deployment, rollback, billing, and security | Future stage — documented only. Not part of the current implementation roadmap |

**Product safety principle:** configuration first; controlled code generation second. Uncontrolled self-modifying production code is not the current design and must not become it without an explicit contract amendment and Roland's approval.

---

## 2. Safety Principles

These apply to every phase, every surface, every track:

1. **No hidden writes.** Every write to a source record is previewed and approved, or it does not happen.
2. **No fake APIs.** Missing integrations are labeled "Not available" or "Not connected" — never mocked as real.
3. **No fake MCP behavior.** Tool access that does not exist is not simulated.
4. **No autonomous external action.** Nothing leaves the system (messages, emails, campaign changes, spending, publishing) without explicit final approval (Section 5, Tier 3).
5. **No silent schema or store changes.** localStorage key additions, renames, and schema changes follow `CLAUDE_OPERATOR_RULES.md` — announced, approved, migrated, never silent.
6. **Protected data is never wiped.** Export/import is additive; backups precede risky phases.

---

## 3. Ownership Model

**Roland owns:** goals, final priorities, creative taste, client relationships, consequential judgment, exceptions, external commitments, final approval.

**Brain Kernel owns:** scanning, signal classification, confidence, missing/stale context detection, pattern recognition, destination suggestions, resolution state, verification logic, internal prioritization calculations.

**Jarvis owns:** explaining Brain Kernel findings, asking the best question, translating natural language into structured proposals, presenting recommendations and alternatives, stating uncertainty honestly, offering a best guess when explicitly requested.

**Future agents own:** executing approved, bounded workflows; producing drafts, research, plans, QA, or structured changes; never bypassing approval and verification rules.

**Canonical operating sequence:**

```
Brain detects → Jarvis explains/asks → Roland approves → system or agent executes → Brain verifies and remembers
```

No surface or future feature may shortcut this sequence for writes. Analysis may run without approval (Section 5, Tier 1); writes may not.

### Engineering binding
- **Enforced by:** the lifecycle contract in `lib/signalLedger.ts` (`resolveSignal()` as the single decision-write entry point) and the `DelegationOwner` type in `lib/brainSignal.ts`.
- **Store affected:** `war-room-signal-ledger-v1`.
- **Migration:** none — already implemented.
- **Roland approval:** required for any new write path that bypasses `resolveSignal()`.
- **Test:** audit that no scanner calls `resolveSignal()` or `addLedgerEntry()` during scan; every decision verb produces exactly one ledger entry.

---

## 4. AI Fluency Operating Model

### The three modes mapped to War Room behavior

**Automation (runs without approval — analysis only):** scan modules; detect missing/stale/conflicting context; analyze uploaded CSVs; calculate metrics; compare snapshots; detect repeated blockers; estimate confidence; produce summaries; propose priorities; verify deterministic changes.

**Augmentation (collaboration with Roland):** ask missing-context questions; explain tradeoffs; provide recommendations; show alternatives; expose uncertainty; help Roland make decisions.

**Agency (bounded, approved execution only):** execute future actions only after approval and inside explicit guardrails; no external action without explicit final approval; future agents operate only on bounded approved work.

### The 4Ds as Brain Kernel lifecycle stages

| 4D | Lifecycle question |
|----|--------------------|
| **Delegation** | Who owns the next step — Roland, Jarvis, Brain Kernel, system automation, or a future agent? |
| **Description** | What context, goal, constraint, source, or definition of done is missing? |
| **Discernment** | Is the signal useful, relevant, urgent, risky, stale, noisy, or sufficiently supported? |
| **Diligence** | Was the action previewed, approved, applied, verified, recorded, and correctly suppressed or resurfaced? |

A signal that cannot answer all four questions has an incomplete lifecycle and is held as a low-confidence item with a `nextQuestion` until the missing context is collected.

---

## 5. Permission Tiers

### Tier 1 — Automatic, no approval (analysis only, no writes to source records)

- mark information as possibly stale
- analyze uploaded CSV
- calculate metrics
- compare snapshots
- detect missing fields
- detect repeated blockers
- estimate confidence
- produce summaries
- recommend ads decisions
- propose reordered priorities

### Tier 2 — Proposal and approval first (structured internal writes)

- change actual task priority
- create a draft task
- activate a real task
- schedule a calendar block
- create/promote knowledge
- update a client field
- change operating mode
- convert a blocker into task, knowledge, or review

### Tier 3 — Explicit final approval (external or destructive)

- send messages or emails
- publish content
- change campaign settings
- spend money
- delete important records
- accept contracts or commitments
- externally act as Roland

Tier 3 capabilities do not exist in the current build and must not be built until the verification contract (Section 13) is implemented and proven.

### Engineering binding
- **Enforced by:** convention now; a future permission-tier check in the proposal/apply path when Tier 3 surfaces are built.
- **Store affected:** none yet.
- **Migration:** none.
- **Roland approval:** required before building any Tier 3 capability.
- **Test:** no code path performs a Tier 2 write without a preceding approved proposal; no Tier 3 code paths exist before the verification contract ships.

---

## 6. Decision Lifecycle Vocabulary

The four user decision verbs on Brain Kernel signals. **Mark Reviewed and Snooze are separate lifecycle decisions.** They are not interchangeable, and neither means resolved or learned.

### Apply
A previewed write to the source record, executed after acceptance. Ledger status: `applied-resolved` (write succeeded, condition gone), `applied-still-detected` (write succeeded, scanner still detects — never suppressed), or `applied-write-failed` (field did not change — never suppressed). Implemented in Sub-phase 3A.

### Reject
No write. The signal is marked not useful for the current source state. Ledger status: `rejected`, suppress mode `until-source-changes` — the signal resurfaces naturally if the source data changes. Implemented in Sub-phase 3A.

### Mark Reviewed
"I have seen this; suppress it for the window appropriate to this signal type."

- Uses the **signal-type-aware default** already established: `MARK_REVIEWED_DEFAULT[signalType]` in `lib/signalLedger.ts` (authoritative mapping — currently `task`/`teas`/`rio` → today; `client`/`ads`/`knowledge` → seven days; `response`/`system` → until source changes).
- May therefore suppress for **today**, **seven days**, or **until source changes** depending on the signal type.
- Ledger status: `reviewed-today`, `reviewed-7days`, or `reviewed-until-source-changes`.
- **Does not mean resolved.** The underlying condition may still exist.
- **Does not mean learned.** Nothing enters future reasoning because of a review.

### Snooze
"Hide this until a time I choose."

- Requires an **explicit user-selected date/time or a supported duration**. Snooze without a user-chosen time is invalid — it is not a default and not a silent fallback.
- Stores the chosen time in `suppressUntil`.
- Ledger status: `snoozed`.
- **Does not mean reviewed, resolved, or learned.**

### Distinction summary

| Verb | Writes source? | Suppression window | Means resolved? | Means learned? |
|------|---------------|--------------------|-----------------|----------------|
| Apply | Yes | Until source changes (if resolved) | Only if verified | No |
| Reject | No | Until source changes | No | No |
| Mark Reviewed | No | Type-aware default | No | No |
| Snooze | No | Explicit user-chosen time | No | No |

This distinction is contractual and must be implemented exactly in Sub-phase 3B before any other lifecycle work.

### Engineering binding
- **Enforced by:** `resolveSignal()` in `lib/signalLedger.ts`; decision verbs in `components/BrainUpdateModal.tsx`.
- **Store affected:** `war-room-signal-ledger-v1`.
- **Migration:** none — `ResolutionStatus` and `SuppressMode` already cover all values. **Note for 3B:** `resolveSignal()` currently derives `suppressUntil` from `suppressMode` via `computeSuppressUntil()`; Snooze requires a small additive optional parameter (explicit `suppressUntil`) — no signature break, no schema change.
- **Roland approval:** 3B scope already approved (Section 16); any new status or mode value requires approval and a type definition first — never a raw string.
- **Test:** review a signal → suppressed for the type-aware window → resurfaces after expiry; snooze with a chosen date → `suppressUntil` equals that date → resurfaces after it; neither verb writes the source record; no UI copy describes either verb as "resolved" or "learned."

---

## 7. Operating Mode Contract

**Modes:** `Balanced`, `Study`, `Client Operator`, `Creative`, `Personal`.

**Default:** infer the current mode from the **Daily Log and active context**. Mode must always stay explainable through Daily Log context — a mode the Daily Log cannot explain is a prohibited system state.

**Manual override:**
- applies for the current day only
- is recorded in the Daily Log / context record
- expires the next day unless renewed
- there is **no disconnected mode toggle** that the rest of the system ignores

**Mode effects (initial):** mode affects signal priority ordering and which destination suggestions surface first. It does not change which signals are scanned. Mode-aware routing beyond ordering is deferred.

**Storage decision — not yet locked:** do **not** assume a separate mode store. The implementing phase must first determine through code inspection whether additive optional Daily Log fields can safely support:

- `inferredMode`
- `manualModeOverride`
- `overrideDate`
- `overrideReason`

A new store is allowed **only if** code inspection proves the existing Daily Log model (`DailyLog` in `lib/dailyTypes.ts`, which already carries `MorningCheckIn.dayFocus` as a proto-mode) cannot support this safely. That finding must be shown to Roland before any store is created.

### Engineering binding
- **Enforced by:** a future `BrainMode` inference function (pure, reading `DailyLog`); the existing `BrainMode` type in `lib/brainSignal.ts`.
- **Store affected:** `DailyLog` (additive optional fields preferred); a new store only with proven necessity and approval.
- **Migration:** additive optional fields — existing Daily Logs remain valid with no migration.
- **Roland approval:** required for the storage decision (additive fields vs. new store) before implementation.
- **Test:** declared `dayFocus`/primary mission produces the expected inferred mode; override is visible in the Daily Log record; override expires next day; at least one consumer (signal ordering) observably changes with mode.

---

## 8. Task Lifecycle Contract

### Readiness levels

**Captured:** title, module/project, source.
**Execution-ready:** next concrete action, priority, scheduling state, linked entity when relevant.
**Context-rich:** reason, estimated duration, dependencies, blocker, definition of done, source evidence.

### Capture behavior

Speech/text capture (e.g., "Call my reference about the recommendation letter next Tuesday") must:
- immediately create an **unapproved draft proposal**
- extract title, next action, date, module, likely priority, and source
- show one-click review
- **not** activate as a real task until approval

Unapproved drafts persist across browser restart, live in a clearly labeled Drafts queue, and are excluded from active planning until approved.

### Scheduling rules

- High-priority tasks require an explicit scheduling state.
- Allowed states: **real date/time**, **all-day date**, **intentional backlog**, **Needs scheduling**.
- Lower-priority captured tasks may temporarily exist without a date.
- **No fake dates.** "Needs scheduling" is an explicit temporary state, not an error and not a fabricated default.

### Draft storage decision — not approved yet

This contract does **not** lock in a storage design for drafts. Before creating any new store, the implementing phase must compare:

**Option A — existing task store with additive lifecycle metadata:** e.g. `lifecycleState: draft | active | completed | archived`, `approvalStatus`, `extractedFields`, `missingContext` flags.

**Option B — a separate draft-task store.**

The comparison must consider: stable task identity; avoiding record movement between stores; avoiding duplicate stores; filtering drafts out of Dashboard, Calendar, Brain counts, and active planning; DataControls export/import; migration risk; and the full set of current task readers (the existing `Task` type in `lib/types.ts` has many consumers — `dueDate`, `section`, and `done` are read across Dashboard, Calendar, and scanners).

**This decision requires scoped code inspection and Roland's approval. It is not made here.**

### Engineering binding
- **Enforced by:** future additive fields on `Task` in `lib/types.ts` (Option A) or a new store (Option B) — pending the inspection above.
- **Store affected:** the task store (`lib/store.ts`) and possibly one new key — pending decision.
- **Migration:** if Option A, additive optional fields with defaults derived from existing data; explicit before/after shown to Roland. If Option B, new key registered in DataControls in the same phase.
- **Roland approval:** **required** — schema change and/or new store, both approval-gated per `CLAUDE_OPERATOR_RULES.md`. JSON export to Google Drive before applying.
- **Test:** a captured draft persists across restart; never appears in Dashboard, Calendar, Brain counts, or active planning; activation requires execution-ready fields; no task ever displays a fabricated date; export/import round-trips drafts without loss.

---

## 9. Knowledge and Source Confidence Contract

The visible Knowledge UI stays simple. Internally, knowledge is typed:

- rules
- facts
- decisions and reasoning
- preferences and creative taste
- playbooks/processes
- lessons
- negative memory / rejected recommendations

**Raw sources** (CSVs, daily logs, AI responses, tasks, client records, campaign updates, uploaded files) may automatically generate **low-confidence knowledge candidates**.

A low-confidence candidate:
- is quarantined and clearly labeled
- may trigger a clarification question
- may support a tentative recommendation
- **cannot** be treated as established truth
- **cannot** authorize external action
- does not reduce confidence in unrelated brain systems
- becomes trusted only through review or deterministic verification

**Source confidence is contextual, not equal:** structured CSV data may be numerically strong but attribution-incomplete; daily logs are high personal context but subjective; AI responses require review; tasks represent execution state, not guaranteed truth; approved knowledge can still become stale.

### Engineering binding
- **Enforced by:** future additive optional fields on `KnowledgeItem` in `lib/knowledgeStore.ts` (sub-type, confidence, staleness); the existing `KnowledgeSubType` type in `lib/brainSignal.ts`; quarantine logic in a future `lib/` module.
- **Store affected:** the knowledge store (existing key — no rename).
- **Migration:** additive optional fields; existing untyped items remain valid.
- **Roland approval:** required for the schema addition; sub-type **filter UI** requires separate explicit approval (backend-only until then, per the design doc).
- **Test:** a candidate generated from a raw source is visibly quarantined; it can trigger a question and a tentative recommendation but never appears as established truth or backs an action proposal; promotion to trusted requires review or deterministic verification, recorded with reason.

---

## 10. Attention and Priority Contract

An internal score may be used for sorting, but reasoning is never hidden behind one number. Every priority decision is explainable through four gates:

| Gate | Inputs |
|------|--------|
| **Consequence** | urgency; risk if ignored; client/revenue impact; hard deadline |
| **Alignment** | active goal; operating mode; importance; Roland-set module priority |
| **Reliability** | confidence; freshness; evidence quality; repeated appearance |
| **Executability** | clarity of next action; required time; dependencies; missing context |

**When priorities conflict and context is insufficient, ask Roland rather than silently choose.**

**Repeated blockers:** repeated appearance raises urgency; show evidence; recommend task, knowledge rule, scheduled review, or ignore/noise. **Never automatically promote repetition into truth.**

### Engineering binding
- **Enforced by:** future pure scoring functions in a `lib/` priority module, reading mode (Section 7), readiness (Section 8), and packets (Section 11).
- **Store affected:** none — pure computation over existing stores.
- **Migration:** none.
- **Roland approval:** not required for the pure functions; required if gate weights become Roland-configurable settings (new store key).
- **Test:** each gate's contribution is inspectable per item; a conflicting pair with insufficient context produces a question, not a silent ordering; a repeated blocker raises urgency with visible evidence and offers the four routings.

---

## 11. Recommendation Packet Contract

Every meaningful recommendation must contain or make available:

1. **Detected** — what was observed
2. **Evidence** — the data points behind it
3. **Why it matters** — consequence
4. **Confidence** — tier, honestly stated
5. **Recommended action**
6. **Alternative**
7. **What requires Roland's judgment**
8. **Verification plan** — how we will know it worked

A compact visual form is allowed for low-risk recommendations, but the underlying fields must exist and be expandable.

### Engineering binding
- **Enforced by:** a future `RecommendationPacket` interface (types-first, in `lib/`), plus adapters from existing proposals/opportunities.
- **Store affected:** none initially — packets are derived, not stored; storage decision deferred until a consumer needs persistence.
- **Migration:** none.
- **Roland approval:** not required for the type; required if packets become a persisted store.
- **Test:** every surfaced recommendation can expand to show all eight fields; no recommendation ships with empty Evidence or missing Confidence; compact form preserves the underlying data.

---

## 12. Learning Vocabulary

These five words are normative. UI copy, Jarvis language, briefings, and reports must use them precisely:

| Term | Meaning |
|------|---------|
| **Observed** | The source changed or a signal was detected. |
| **Recorded** | Structured information was saved. |
| **Resolved** | The condition that triggered the signal no longer exists. |
| **Learned** | Approved information can affect future reasoning. |
| **Adapted** | Verified evidence changed future prioritization or behavior under an explicit rule. |

**Do not say "Brain learned" because a proposal moved to Accepted or a field was written.** A written field is Recorded. It is Resolved only when the scanner no longer detects the condition. It is Learned only when approved information actually feeds future reasoning. It is Adapted only when behavior changed under an explicit, verifiable rule.

### Engineering binding
- **Enforced by:** copy review against this table in every UI phase; eventually a shared label map so surfaces cannot invent their own learning language.
- **Store affected:** none.
- **Migration:** none.
- **Roland approval:** not required; this section is the standing approval.
- **Test:** vocabulary audit — no UI string claims a higher learning state than the ledger and verification data support.

---

## 13. Verification Contract

Verification depends on signal type. One verification model for everything is prohibited.

**Deterministic field issue:** confirm the destination changed; re-run the relevant scanner; compare source snapshot; confirm the signal disappeared.

**Task:** verify the task exists with required context; later verify against the definition of done. **Creating a task does not mean the real-world issue is solved.**

**Ads / study / sales / pattern:** wait for new data; compare outcome; preserve the original decision and its evidence.

**Subjective / external:** request Roland's confirmation; record the confirmation and the reason.

### Verification precedes the full Daily Briefing

**Signal-specific verification must be implemented before the full Combined Daily Briefing UI.** The briefing must not describe anything as resolved, learned, or adapted unless the verification contract for that signal type exists and ran.

Revised dependency order:
1. complete decision paths (Sub-phase 3B, then Learning Loop decisions)
2. establish mode / task / recommendation / knowledge contracts
3. complete signal-specific verification
4. then implement the full Combined Daily Briefing

A **limited read-only briefing** may come earlier **only if** it labels items honestly using only: **detected**, **pending**, **unresolved**, **needs verification**. It must not overstate learning or resolution.

### Engineering binding
- **Enforced by:** future per-type verification functions; the deterministic path partially exists (`verifyProposalResolution` / `sourceSnapshotAfter` in `lib/signalLedger.ts`).
- **Store affected:** `war-room-signal-ledger-v1` (verification fields already in the entry shape).
- **Migration:** none — fields exist.
- **Roland approval:** not required for deterministic verification; subjective-confirmation UI is a Tier 2 surface and follows normal phase approval.
- **Test:** an applied deterministic fix is confirmed by re-scan and snapshot comparison; an applied-but-still-detected signal resurfaces; an outcome-based decision preserves its original evidence; a subjective item shows "needs verification" until Roland confirms.

---

## 14. Surface Responsibilities

| Surface | Responsibility |
|---------|---------------|
| **Daily Briefing** | Combined daily operating entry point. |
| **Dashboard** | Execution load: tasks, objectives, blockers. **Owns execution load, not brain integrity** — brain signals do not route to the Dashboard as alerts. |
| **Brain Room** | Health, status, and explanation surface: critical warnings, the three questions, context integrity, recommendations, recent resolutions, expandable low-confidence signals. |
| **Jarvis** | Question and command interface. |
| **Brain Update** | The approval/write surface: preview, approval, write, correction. The only write-approval surface today. |
| **Learning Loop** | Mostly internal detection/prioritization engine **until trustworthy**. |
| **Knowledge** | Simple visible library backed by typed internal context. |
| **Calendar** | Schedule reality. Full automated writes remain deferred until lifecycle contracts are reliable. |

These boundaries are approved product decisions. Collapsing surfaces into each other, or routing brain signals directly to the Dashboard, violates this contract.

### Engineering binding
- **Enforced by:** the files-not-touched lists in each phase spec; code review against this table.
- **Store affected:** none.
- **Migration:** none.
- **Roland approval:** required to change any surface's responsibility.
- **Test:** route smoke tests confirm each surface shows only its assigned content class; no brain-integrity alert renders on the Dashboard.

---

## 15. Daily Opening Experience

### Returning user

Open to a **Combined Daily Briefing**, not a raw Dashboard or Brain Room. Primary content:

- critical warnings shown separately
- **exactly three primary questions or decisions** before expansion
- what changed since the prior session
- recommended next actions
- approved actions available for execution

**Question selection order:** (1) current operating mode, (2) urgency and consequence, (3) information value — how many systems an answer unlocks. **Do not simply display the three loudest warnings.**

### First-time or low-context user

Begin with Description and Augmentation rather than warnings. Initial onboarding questions:

1. What are you trying to manage or accomplish?
2. Which systems should your War Room include?
3. What matters most during the next seven days?

The initial War Room is generated through **configuration and safe existing modules** — never through code generation.

### Engineering binding
- **Enforced by:** future briefing composition logic (Capability Layer H) reading mode, priority gates, packets, and the ledger diff; the existing `briefingGen.ts` text briefing is a predecessor, not this contract's implementation.
- **Store affected:** none new for the read-only briefing; session-diff bookkeeping may require an additive field (approval-gated if it becomes a new key).
- **Migration:** none initially.
- **Roland approval:** required before the briefing becomes the opening route.
- **Test:** the three questions are reproducibly selected by the stated order, not severity alone; "what changed" matches the ledger diff since the prior session; the limited early briefing uses only detected/pending/unresolved/needs-verification labels.

---

## 16. Capability-Layer Roadmap

Engineering phase names stay where they exist: **Phase 3.12J-Core**, **Sub-phase 3A** (committed at `0c82547`), **Sub-phase 3B** (next). The larger roadmap is organized as **capability layers**, not a generic numbered sequence. Each layer depends only on layers above it.

| Layer | Capability | Content |
|-------|-----------|---------|
| **A** | Governance and lifecycle completion | This contract (docs-only). Sub-phase 3B: Review/Snooze. Then Learning Loop decision paths reusing the same four-verb pattern (Layer F finishes this). |
| **B** | Operating mode | Mode inference from Daily Log; manual override with daily expiry; storage decision per Section 7. |
| **C** | Task and context readiness | Readiness schema; draft capture; draft storage decision per Section 8 (Option A vs. B inspection + approval). |
| **D** | Recommendation and priority intelligence | `RecommendationPacket` type and adapters; four-gate priority functions. |
| **E** | Knowledge confidence | Sub-types, confidence, staleness as additive fields; quarantine logic; source confidence table. |
| **F** | Learning Loop decisions | Wire `LearningOpportunity` cards to `resolveSignal()` with the same verbs and semantics as Section 6. |
| **G** | Verification | Signal-specific verification per Section 13. **Gates Layer H.** |
| **H** | Daily Briefing | Full Combined Daily Briefing per Section 15, composing B + D + F + G. A limited read-only briefing may land earlier under Section 13's labeling rules. |
| **I** | CRM/Ads intelligence | CRM priority order (campaign performance → lead generation → lead follow-up → support) as scanners through the same lifecycle. |
| **J** | Jarvis orchestration | Jarvis reads ledger, mode, packets; asks `nextQuestion`s; honest uncertainty patterns. |
| **K** | Agents and integrations | Bounded approved workflows; MCP; Tier 3 enforcement. Deferred until A–J are stable. |
| **L** | War Room Builder | Track 2 onboarding → safe module configuration. Tracks 3 and 4 remain documentation-only. |

### Sub-phase 3B — Brain Update Review and Snooze Lifecycle (next engineering phase)

**Scope:**
- Review and Snooze only, with the exact semantics of Section 6
- existing `BrainUpdateModal` surface
- `resolveSignal()` ledger writes (with the additive optional explicit-`suppressUntil` parameter for Snooze)
- correct suppression semantics per signal type

**Explicitly out of scope:**
- no Learning Loop-only actions
- no mode/task/knowledge schema changes
- no new stores
- no large UI redesign

**QA:** `npx tsc --noEmit` clean; `npm run build` clean; manual QA — review a proposal → re-scan → suppressed for the type-aware window; snooze with a chosen date → suppressed until that date; export shows correct ledger entries; `git status` shows only expected files.

---

## 17. Amendment Rule

This contract changes only through an explicit commit that touches this file, with the change described and approved by Roland. No phase may redefine a contract term, surface responsibility, permission tier, or lifecycle semantic in passing. If an implementation phase discovers this contract is wrong, the phase stops, the finding is reported, and the contract is amended first.

---

*End of War Room Operating Contract.*
