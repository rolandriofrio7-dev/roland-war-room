# Operator Lab #2 — Readiness Report

> Date: 2026-06-11 · Checkpoint: **3.12G accepted** (commit `353fd06`)
> Backup: `war-room-backup-phase-3-12g-guided-brain-update-modal-layer-working.json`
> Scope of this lab: docs only. Zero app runtime changes, zero MCP wiring, zero hooks enabled, zero agents created.

## A. Current operator inventory

### 1. Project skills (`.claude/skills/`)
| Skill | Trigger |
|---|---|
| `war-room-agent-voice` | Any AI/Jarvis response language, briefing formats, TTS, client replies |
| `war-room-design-system` | Any War Room UI/visual change |

### 2. Custom slash commands (`.claude/commands/`)
| Command | Job |
|---|---|
| `/wr-context-check` | Context health → continue vs fresh session |
| `/wr-phase-packet` | Minimum source packet to start next phase fresh |
| `/wr-qa-report` | Completion report → exact browser tests + backup decision + next phase |

### 3. Hooks
- **Project/user level: none.** No `hooks` key in `.claude/settings.local.json` or `~/.claude/settings.json`.
- **Plugin level: one.** Superpowers ships a `SessionStart` hook (matcher `startup|clear|compact`) that loads its skill system. Harmless, read-only.

### 4. Subagents
- **Custom: none.** No `.claude/agents/` directory exists.
- Built-in harness agent types are available (general-purpose, Explore, Plan, etc.) but nothing War Room–specific. Backlog: `subagents-backlog.md`.

### 5. MCP config
- **None.** No `.mcp.json` at project root or in `web/`. No MCP servers configured anywhere. Research checklist: `mcp-research-checklist.md`.

### 6. Permissions / settings
- `.claude/settings.local.json` — permissions.allow only: `Bash(cat /tmp/nextdev.log …)`, `Read(//private/tmp/**)`.
- `~/.claude/settings.json` — model `claude-fable-5`, superpowers plugin enabled, statusline script, effort `xhigh`, dark theme. No hooks, no extra permissions.
- `web/package.json` scripts: `dev`, `build`, `start` only. No test/lint/qa scripts yet.

### 7. Superpowers commands relevant to War Room
14 skills installed. The ones that matter for phase work:
- **`brainstorming`** — before any new feature/phase design (spec → approval gate)
- **`writing-plans` / `executing-plans`** — phase spec → stepwise implementation plan
- **`systematic-debugging`** — any bug/regression, root cause before fixes (used to crack the 3.12G QA findings)
- **`test-driven-development`** + **`verification-before-completion`** — evidence before "done" claims
- **`requesting-code-review` / `receiving-code-review`** — pre-merge review discipline
- **`using-git-worktrees`** — isolate risky phases now that git exists
- **`subagent-driven-development` / `dispatching-parallel-agents`** — later, once custom subagents exist

## C. Skill plan — first two to build

Order is deliberate: **QA harness before phase automation**, because `war-room-phase-runner` ends by calling the QA loop. Build the dependency first.

### 1) `war-room-qa-check` (build first)
- **Purpose:** Stand up the seeded Playwright QA loop against a production build on side port 3111, with synthetic localStorage seeds. Turns "Claude says it passed" into screenshots + assertions.
- **Trigger / use case:** Before any phase reports complete; after any risky change; re-verifying a checkpoint.
- **Input:** Routes touched + expected values/behaviors to assert + which seed scenario (full-data vs missing-fields).
- **Output:** PASS/FAIL list per assertion, screenshots, exact failing selectors.
- **Safety rule:** Never runs against the real browser profile or real localStorage. Side port only, seeded synthetic data only, kills its own server when done. Read-only on the repo.
- **When NOT to use:** Mid-implementation (wasteful — run at phase end); when the dev server with real data is open on 3000 (port/profile confusion risk); for pure docs/operator changes.

### 2) `war-room-phase-runner` (build second)
- **Purpose:** Run a "Phase 3.x" spec end-to-end with the standard discipline: parse spec → task list → implement → `tsc` → `next build` → `war-room-qa-check` → structured completion report.
- **Trigger / use case:** Any pasted phase spec ("Phase 3.12H: …").
- **Input:** The phase spec + phase packet from `/wr-phase-packet`.
- **Output:** Implemented changes + completion report (files changed, safety gates respected, QA evidence, known limitations, backup recommendation).
- **Safety rule:** Hard-stops on the standing rules — never touches localStorage schemas without an explicit migration step in the spec, never starts Agent Team MVP, never wires MCP, requires backup-exported confirmation before phases that change stored data.
- **When NOT to use:** Exploratory/spike work (no spec = nothing to enforce); repairs mid-phase (use `systematic-debugging` directly); anything outside `web/`.

**Verdict:** No other skill should jump the queue. `war-room-mobile-qa` folds into `war-room-qa-check` as a 390px pass later; `war-room-ads-readout-audit` becomes a subagent (see backlog) because it's read-only scanning, not a workflow.

## G. Lab outcome snapshot
- App runtime code changed: **no**
- MCP wired: **no** · Hooks enabled: **no** · Subagents created: **no**
- Files created: this report, `subagents-backlog.md`, `hooks-backlog.md`, `mcp-research-checklist.md`
- Next operator step: build `war-room-qa-check` as a skill in `.claude/skills/`, then dry-run it against the 3.12G checkpoint before 3.12H starts.
