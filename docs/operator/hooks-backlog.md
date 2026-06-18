# Hooks Backlog

> **Nothing enabled.** No hooks exist in project or user settings today (only the
> Superpowers plugin's own SessionStart hook). Hooks execute shell commands
> automatically — that's the standing reason every entry here is parked:
> the operator layer gets observability first, automation last.
> When one graduates, it goes through `update-config` into `.claude/settings.local.json`
> as a **warn/print-only** command — never auto-fixing, never blocking silently without explanation.

## 1. Destructive-command warning
- **Trigger event:** `PreToolUse` (matcher: `Bash`)
- **Purpose:** Print a loud warning when a pending command matches `rm -rf`, `localStorage.clear`, `git reset --hard`, `git clean`, or writes into `web/public`/data paths — the exact class of mistake the backup ritual exists for.
- **Risk:** Low if warn-only. Real risk is a **blocking** version with a bad regex that breaks legitimate commands mid-phase (false positives on e.g. `grep "rm -rf"`).
- **Safe implementation idea:** Script reads the tool input JSON from stdin, greps the command string against a pattern list, prints `⚠ WAR ROOM: destructive pattern <X> — backup current?` to stderr, **exits 0 always** (never blocks).
- **Why not today:** Pattern list should be derived from real near-misses, not guesses. Collect 3.12H session evidence first; a noisy warner gets ignored, which is worse than none.

## 2. Post-edit build nudge
- **Trigger event:** `PostToolUse` (matcher: `Edit|Write`)
- **Purpose:** When the edited path matches `web/(app|components|lib)/**`, remind: "app code changed — run `tsc --noEmit` + `next build` before claiming done."
- **Risk:** Low-to-medium: pure noise risk. Fires on every edit in a multi-edit phase → 30 identical reminders → trained blindness. Must NOT auto-run the build (slow, surprising CPU, lock conflicts with a running dev server).
- **Safe implementation idea:** Print-only, debounced — touch a marker file in `/tmp` and stay silent if the last nudge was <10 min ago. Never executes tsc/build itself.
- **Why not today:** Superpowers' `verification-before-completion` skill already covers the discipline at the right moment (phase end, not per-edit). Add the hook only if a phase ships unverified despite the skill.

## 3. Session-end commit/backup reminder
- **Trigger event:** `Stop` or `SessionEnd`
- **Purpose:** If `git status` is dirty or last commit predates session start, print: "Uncommitted War Room changes — commit checkpoint + consider DataControls export."
- **Risk:** Low. Worst case is a stale reminder when the dirt is intentional WIP.
- **Safe implementation idea:** `git status --porcelain | head` → if non-empty, print one reminder line with the dirty file count. Exit 0. No auto-commit ever — commit messages need a human-decided phase name.
- **Why not today:** Git is one commit old (`353fd06`). Let the manual commit ritual run for 2–3 phases so the reminder text matches the real workflow instead of an imagined one.

## 4. Phase-boundary reminder
- **Trigger event:** `Notification` (or `SessionStart` matcher `startup`)
- **Purpose:** Surface the standing phase rules at moments of drift: current checkpoint name, "no Agent Team MVP, no MCP wiring," backup status — the things that got violated historically when context ran long.
- **Risk:** Low, but it duplicates what CLAUDE.md + memory already inject every session. Redundant context costs tokens (see `token-routine.md`).
- **Safe implementation idea:** SessionStart variant that echoes one line from a `docs/operator/CHECKPOINT` file (single source of truth, updated by the docs-librarian subagent later).
- **Why not today:** Memory system already carries checkpoint state reliably (proved this session). Add only if a future session demonstrably loses checkpoint awareness.

## Graduation order
When evidence justifies it: **#3 first** (cheapest, lowest noise), then **#1** (with a real near-miss-derived pattern list), then re-evaluate #2 and #4 — both may stay permanently unnecessary.
