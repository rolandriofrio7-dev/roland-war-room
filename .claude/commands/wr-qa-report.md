---
description: Turn a Claude completion report into exact browser tests, a backup decision, and the next safest phase
argument-hint: [paste the completion report, or reference the report above]
---

Review this War Room completion report as a skeptical QA operator: $ARGUMENTS

If no report is pasted, use the most recent completion report in this conversation.

Output three sections, nothing else:

## 1. Exact browser tests for Roland
Numbered click-by-click checks he can run in under 10 minutes on his REAL data (not seeded data). Each step: URL → action → exactly what he should see, with real expected values where the report names them. Always include:
- the primary changed page (desktop)
- one mobile viewport check
- one exclude/restore or undo path if history was touched
- one "missing data is labeled, not faked" check if ads/readout was touched
- /health loads and Export works

## 2. Backup decision
Say plainly: export a DataControls backup NOW or not, and why. Default to YES after any phase that touched stores, import/export, or snapshot history. Give the exact steps (/health → Export, file lands in Downloads).

## 3. Next safest phase
Recommend ONE next move (not a menu): either a stabilization step (if the report shows limitations that bite soon) or the next planned phase. One paragraph: what it is, why it's the lowest-risk highest-leverage next step, and what it must not touch. Flag anything in the report that smelled like an unverified claim — anything "should work" that was not actually tested.
