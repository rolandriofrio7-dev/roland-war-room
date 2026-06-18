# Skill Backlog

> Not built yet — build one at a time, only when the manual version gets repetitive.
> Existing project skills: `war-room-agent-voice`, `war-room-design-system`
> (live in `.claude/skills/<name>/SKILL.md`, auto-trigger on relevant work).

## war-room-phase-runner
- **Purpose:** Run a War Room build phase end-to-end with the standard discipline: parse spec → task list → implement → tsc → build → seeded visual QA → structured completion report.
- **When to use:** Any "Phase 3.x" spec paste.
- **Input:** The phase spec + the phase packet (from `/wr-phase-packet`).
- **Output:** Implemented changes + completion report in the standard format (root cause, files changed, safety gates, QA results, limitations).

## war-room-qa-check
- **Purpose:** Stand up the seeded Playwright QA loop against a production build on a side port (3111), with localStorage seeds that never touch real data.
- **When to use:** Before any phase reports complete; after risky merges.
- **Input:** Expected values/behaviors to assert; which seed scenario (full-CSV vs missing-fields — see `/tmp/wr-qa-312f` patterns, qa.js/qa3.js).
- **Output:** PASS/FAIL list + screenshots + exact failures with selectors.

## war-room-mobile-qa
- **Purpose:** Mobile-specific pass: 390×844 viewport, no horizontal overflow, chips/warnings readable, modals usable, PWA shell intact.
- **When to use:** Any UI-touching phase, as the final QA step.
- **Input:** Routes touched this phase.
- **Output:** Mobile screenshots + overflow/usability verdict per route.

## war-room-ads-readout-audit
- **Purpose:** Verify the ads truth model holds: every metric surface reads via `lib/adsReadout.ts` (`knownValue()`), missing stays missing, no stored-field leaks, no auto-sync, Postscript/Meta separation intact.
- **When to use:** After any change near ads, Jarvis ads commands, briefings, or agents that read campaign data.
- **Input:** None (scans the read paths: grep for `war-room-ads-v1` direct reads outside adsReadout).
- **Output:** List of violations with file:line + suggested fix; clean bill otherwise.

## war-room-agent-safety
- **Purpose:** Pre-flight checklist for the Agent Team MVP: every agent reads via canonical readouts, proposes instead of writes, all writes behind explicit user approval, no fake integrations, kill-switch path.
- **When to use:** Before and during any agent-building phase (3.12G+).
- **Input:** The agent spec being built.
- **Output:** Pass/fail per safety rule + required gates before shipping.

## war-room-integration-research
- **Purpose:** Research one real integration (Meta API, Postscript, etc.) against official docs only — auth model, rate limits, minimum scopes, sandbox availability — and produce an honest feasibility note. Never stubs or fakes.
- **When to use:** Before wiring any MCP/API from `mcp-plan.md`.
- **Input:** Integration name + what War Room needs from it.
- **Output:** Feasibility note: auth steps, scopes, costs, risk, recommended phase placement.
