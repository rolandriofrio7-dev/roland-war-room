---
description: Build the minimum source packet to start the next War Room phase in a fresh session
argument-hint: [phase name or one-line goal]
---

Build the minimum source packet for the next phase: **$ARGUMENTS**

Inspect only what you need (memory notes, git/file state, the specific modules the phase touches). Do not re-read the whole codebase. Then output a single packet, maximum ~40 lines, in this exact structure:

## Phase Packet — $ARGUMENTS

**Current status (3–5 lines):** last completed phase, verified state (tsc/build/QA), and the one-line truth model (latest non-excluded snapshot = current ads truth; missing stays missing; no auto-sync of stored fields).

**Files to inspect (with why):** the shortest list of files this phase actually touches. Use `path:line-range` where possible. Default candidates: `web/lib/adsReadout.ts`, `web/lib/intakeRouting.ts`, `web/lib/brainUpdate.ts`, `web/lib/brainLearningLoop.ts`, `web/components/DataControls.tsx`, `web/app/ads/page.tsx` — include only those relevant.

**Non-negotiables:** no localStorage reset · no data deletion · no store key changes · no auto-sync of stored fields · no fake AI/API/MCP integrations · nothing writes without user approval · preserve DataControls export/import · preserve exclude/restore/delete history behavior · preserve mobile.

**Test requirements:** `npx tsc --noEmit` · `npm run build` · seeded Playwright visual QA loop (temporary tooling outside the project is fine) covering desktop + mobile + the phase's specific behaviors, before reporting complete.

**Backup rule:** Roland exports a DataControls backup (/health → Export) before the phase runs anything that writes.

**Out of scope:** name what this phase must NOT touch.

End with: "Start a fresh session, paste this packet plus the phase spec. Do not paste old chat history."
