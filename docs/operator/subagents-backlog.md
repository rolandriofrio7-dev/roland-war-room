# Subagents Backlog

> Not created yet. None of these exist as `.claude/agents/*.md` files.
> Rule: every War Room subagent starts **read-only**. A subagent earns write access
> only after its read-only version has been useful for at least one full phase.
> "Safe before 3.12H" = can run today against the 3.12G checkpoint without risk.

## war-room-qa-reviewer
- **Purpose:** Turn a phase completion report into a concrete browser test plan and verify claims against the actual code (what `/wr-qa-report` does, but agent-run so it can read files itself).
- **Allowed:** Read any file in repo; read completion reports; produce test plans.
- **Forbidden:** Edits of any kind; running the app; touching localStorage; git commands.
- **Output:** Markdown — claims vs evidence table, exact browser tests (route, action, expected), backup decision, risk rating.
- **Safe before 3.12H:** ✅ Yes — pure read.

## war-room-code-safety-reviewer
- **Purpose:** Pre-merge diff review specialized for War Room invariants: localStorage key touches, schema changes, z-layer violations (`lib/zLayers.ts` tokens vs raw z-50), ads truth-model leaks, route-registration misses (`PAGE_TITLES`/`PAGE_LABELS`).
- **Allowed:** Read repo; `git diff`/`git log` (read-only git).
- **Forbidden:** Edits; `git commit/checkout/reset`; running build commands that write artifacts.
- **Output:** Findings list with file:line, severity (blocker/warn/note), and the invariant each violates.
- **Safe before 3.12H:** ✅ Yes — and should review the 3.12H diff when it exists.

## war-room-docs-librarian
- **Purpose:** Keep `docs/` truthful after each phase: checkpoint status, backlog states, stale references (e.g., docs claiming a feature exists that QA showed doesn't).
- **Allowed:** Read everything; **write only inside `docs/`**.
- **Forbidden:** Any write outside `docs/`; deleting docs; rewriting history sections (append corrections instead).
- **Output:** Updated docs + a one-paragraph changelog of what it corrected and why.
- **Safe before 3.12H:** ✅ Yes — docs-only writes are the one allowed write class.

## war-room-ads-readout-auditor
- **Purpose:** Enforce the ads truth model: every metric surface reads via `lib/adsReadout.ts` (`knownValue()`), missing stays missing, no direct `war-room-ads-v1` reads outside the readout layer, Postscript/Meta separation intact.
- **Allowed:** Read + grep `web/lib` and `web/components`; read `docs/`.
- **Forbidden:** Edits; running the app; proposing schema changes (report only).
- **Output:** Violations with file:line + suggested fix, or a clean bill. Pass/fail verdict.
- **Safe before 3.12H:** ✅ Yes — pure static scan.

## war-room-mobile-qa-auditor
- **Purpose:** 390×844 Playwright pass on a seeded side-port build: no horizontal overflow, modals usable, orb/sheet/drawer layering correct, PWA shell intact.
- **Allowed:** Build to a temp dir; run server on side port 3111; Playwright with synthetic seeds; screenshots to `/tmp`.
- **Forbidden:** Port 3000; the real browser profile; real localStorage; any repo edits.
- **Output:** Screenshot set per route + overflow/usability verdict + failing selectors.
- **Safe before 3.12H:** ⚠️ Yes with care — it executes a server. Run only when no real dev session is open. First candidate to formalize *after* `war-room-qa-check` skill exists (it will share that harness).

## war-room-integration-researcher
- **Purpose:** Research one integration at a time from `mcp-research-checklist.md` against OFFICIAL docs only — auth model, scopes, rate limits, read-only endpoints, MCP server availability — and produce a wiring proposal for approval.
- **Allowed:** WebSearch/WebFetch of official vendor docs; read `docs/operator/`; write only to `docs/operator/research/`.
- **Forbidden:** Wiring anything; creating `.mcp.json`; storing credentials; non-official sources presented as fact.
- **Output:** Per-integration research memo: scopes table, read-only path, risk register, go/no-go recommendation.
- **Safe before 3.12H:** ✅ Yes — research is independent of app phases. Belongs **before Agent Team MVP** so wiring decisions are pre-made.

## Build order recommendation
1. `war-room-code-safety-reviewer` (guards 3.12H itself)
2. `war-room-qa-reviewer` (verifies 3.12H's completion report)
3. `war-room-docs-librarian` → 4. `war-room-ads-readout-auditor` → 5. `war-room-mobile-qa-auditor` → 6. `war-room-integration-researcher`
